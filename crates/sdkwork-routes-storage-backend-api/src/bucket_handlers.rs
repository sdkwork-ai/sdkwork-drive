use crate::app_context::DriveRequestContext;
use crate::audit::record_storage_provider_audit;
use crate::dto::{
    ListProviderBucketsQuery, ProviderBucketListItemResponse, ProviderBucketMutationResponse,
    ProviderBucketResponse,
};
use crate::error::{map_object_store_route_error, ProblemDetail};
use crate::object_store::build_bucket_store_for_provider;
use crate::provider_lookup::get_active_provider;
use crate::response::{
    no_content, success_item, success_list_page_simple, StorageItemHttpResponse,
    StorageListHttpResponse,
};
use crate::state::AdminStorageState;
use crate::tencent_appid::{
    align_provider_bucket_appid, map_bucket_operation_error, unresolved_bucket_appid_error,
};
use crate::validators::{next_page_token, parse_offset_page};
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use sdkwork_drive_contract::drive::domain_events::admin_audit;
use sdkwork_drive_storage_contract::{
    CreateBucketRequest, DeleteBucketRequest, HeadBucketRequest, ListBucketsRequest,
};

/// S3 ListBuckets returns the full account inventory in one call.
/// Bounded L3 admin exception (PAGINATION_SPEC §2.3): inventory capped at
/// `MAX_ADMIN_BUCKET_LIST_ITEMS`, then offset-paginated for the HTTP response.
const MAX_ADMIN_BUCKET_LIST_ITEMS: usize = 200;

pub(crate) async fn head_storage_provider_bucket(
    State(state): State<AdminStorageState>,
    Extension(ctx): Extension<DriveRequestContext>,
    Path(provider_id): Path<String>,
) -> Result<StorageItemHttpResponse<ProviderBucketResponse>, (StatusCode, Json<ProblemDetail>)> {
    let tenant_id = ctx.resolve_tenant_id()?;
    let provider = get_active_provider(&state, &tenant_id, &provider_id).await?;
    let object_store = build_bucket_store_for_provider(&state, &provider).await?;
    let result = object_store
        .head_bucket(HeadBucketRequest {
            bucket: provider.bucket.clone(),
        })
        .await
        .map_err(map_object_store_route_error)?;
    Ok(success_item(ProviderBucketResponse {
        provider_id,
        bucket: result.bucket,
        exists: result.exists,
    }))
}

pub(crate) async fn list_storage_provider_buckets(
    State(state): State<AdminStorageState>,
    Extension(ctx): Extension<DriveRequestContext>,
    Path(provider_id): Path<String>,
    Query(query): Query<ListProviderBucketsQuery>,
) -> Result<
    StorageListHttpResponse<ProviderBucketListItemResponse>,
    (StatusCode, Json<ProblemDetail>),
> {
    let page = parse_offset_page(query.page_size, query.page_token)?;
    let tenant_id = ctx.resolve_tenant_id()?;

    let provider = get_active_provider(&state, &tenant_id, &provider_id).await?;
    let configured_bucket = provider.bucket.clone();
    let object_store = build_bucket_store_for_provider(&state, &provider).await?;
    let result = object_store
        .list_buckets(ListBucketsRequest)
        .await
        .map_err(map_object_store_route_error)?;
    if result.items.len() > MAX_ADMIN_BUCKET_LIST_ITEMS {
        return Err(crate::error::problem(
            StatusCode::PAYLOAD_TOO_LARGE,
            "bucket inventory too large",
            format!(
                "account exposes more than {MAX_ADMIN_BUCKET_LIST_ITEMS} buckets; narrow credentials or contact platform support"
            ),
            sdkwork_drive_http::api_problem::SdkWorkResultCode::ValidationError,
        ));
    }
    let mut mapped_items: Vec<ProviderBucketListItemResponse> = result
        .items
        .into_iter()
        .map(|item| ProviderBucketListItemResponse {
            configured: item.bucket == configured_bucket,
            bucket: item.bucket,
            exists: true,
            creation_date_epoch_ms: item.creation_date_epoch_ms,
            region: item.region,
        })
        .collect();
    // The configured bucket is the operator's initialization target, so it must
    // be visible even before the vendor inventory contains it. Without this row
    // a fresh account looks empty and there is nothing to create the bucket from.
    if !configured_bucket.trim().is_empty()
        && !mapped_items
            .iter()
            .any(|item| item.bucket == configured_bucket)
    {
        mapped_items.push(ProviderBucketListItemResponse {
            bucket: configured_bucket,
            configured: true,
            exists: false,
            creation_date_epoch_ms: None,
            region: provider.region.clone(),
        });
    }
    mapped_items.sort_by(|left, right| left.bucket.cmp(&right.bucket));
    let start = page.offset as usize;
    let take = (page.limit as usize).saturating_add(1);
    let end = (start + take).min(mapped_items.len());
    let mut items = if start >= mapped_items.len() {
        Vec::new()
    } else {
        mapped_items[start..end].to_vec()
    };
    let next_page_token = next_page_token(&mut items, page);
    Ok(success_list_page_simple(items, page, next_page_token))
}

/// Idempotent bucket initialization: ensures the provider's configured bucket
/// exists on its vendor. Re-running converges (`changed: false`) instead of
/// surfacing vendor-specific "already exists" errors.
pub(crate) async fn create_storage_provider_bucket(
    State(state): State<AdminStorageState>,
    Extension(ctx): Extension<DriveRequestContext>,
    Path(provider_id): Path<String>,
) -> Result<
    StorageItemHttpResponse<ProviderBucketMutationResponse>,
    (StatusCode, Json<ProblemDetail>),
> {
    let operator_id = ctx.resolve_operator_id()?;
    let tenant_id = ctx.resolve_tenant_id()?;

    let mut provider = get_active_provider(&state, &tenant_id, &provider_id).await?;
    // This route is the drive console's own "initialize bucket" action and the
    // one the Cloud Router bucket page calls after switching targets. A Tencent
    // COS bucket is addressed as `<name>-<APPID>`, so a bare or placeholder name
    // has to be repaired here as well; otherwise this action fails with the
    // vendor's opaque `Access Denied.` while the provider-level initialization
    // succeeds, and the two entry points disagree about the same configuration.
    let appid_alignment = align_provider_bucket_appid(&state, &mut provider, &operator_id).await?;
    if let Some(problem) = unresolved_bucket_appid_error(&provider, &appid_alignment) {
        return Err(problem);
    }
    let object_store = build_bucket_store_for_provider(&state, &provider).await?;
    let result = object_store
        .create_bucket(CreateBucketRequest {
            bucket: provider.bucket.clone(),
        })
        .await
        .map_err(|error| map_bucket_operation_error(&provider, &appid_alignment, error))?;
    if result.created {
        record_storage_provider_audit(
            &state,
            admin_audit::storage_provider::BUCKET_CREATED,
            &provider_id,
            &operator_id,
            &tenant_id,
        )
        .await?;
    }
    Ok(success_item(ProviderBucketMutationResponse {
        provider_id,
        bucket: result.bucket,
        changed: result.created,
    }))
}

pub(crate) async fn delete_storage_provider_bucket(
    State(state): State<AdminStorageState>,
    Extension(ctx): Extension<DriveRequestContext>,
    Path(provider_id): Path<String>,
) -> Result<StatusCode, (StatusCode, Json<ProblemDetail>)> {
    let operator_id = ctx.resolve_operator_id()?;
    let tenant_id = ctx.resolve_tenant_id()?;

    let provider = get_active_provider(&state, &tenant_id, &provider_id).await?;
    let object_store = build_bucket_store_for_provider(&state, &provider).await?;
    let result = object_store
        .delete_bucket(DeleteBucketRequest {
            bucket: provider.bucket.clone(),
        })
        .await
        .map_err(map_object_store_route_error)?;
    record_storage_provider_audit(
        &state,
        admin_audit::storage_provider::BUCKET_DELETED,
        &provider_id,
        &operator_id,
        &tenant_id,
    )
    .await?;
    let _deleted = result.deleted;
    Ok(no_content())
}
