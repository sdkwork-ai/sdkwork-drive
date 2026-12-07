use crate::app_context::DriveRequestContext;
use crate::audit::record_storage_provider_audit;
use crate::dto::{
    BucketCorsConfigurationResponse, BucketCorsRuleRequest, BucketCorsRuleResponse,
    ListProviderBucketsQuery, ProviderBucketCorsQuery, ProviderBucketListItemResponse,
    ProviderBucketMutationResponse, ProviderBucketResponse, PutBucketCorsRequest,
};
use crate::error::{
    map_object_store_route_error, problem, validation_problem, ProblemDetail, SdkWorkResultCode,
};
use crate::object_store::{
    build_bucket_store_for_provider, build_bucket_store_for_provider_in_region,
};
use crate::provider_lookup::get_active_provider;
use crate::response::{
    no_content, success_item, success_list_page_simple, StorageItemHttpResponse,
    StorageListHttpResponse,
};
use crate::state::AdminStorageState;
use crate::tencent_appid::{
    align_provider_bucket_appid, map_bucket_operation_error, unresolved_bucket_appid_error,
};
use crate::validators::{
    next_page_token, parse_offset_page, resolve_object_bucket, resolve_object_region,
};
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::{Extension, Json};
use sdkwork_drive_contract::drive::domain_events::admin_audit;
use sdkwork_drive_storage_contract::{
    BucketCorsApiSupport, BucketCorsRule, CreateBucketRequest, DeleteBucketRequest,
    GetBucketCorsRequest, HeadBucketRequest, ListBucketsRequest,
    PutBucketCorsRequest as PutBucketCorsCommand,
};
use sdkwork_drive_workspace_service::domain::storage_provider::DriveStorageProvider;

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

/// Upper bound on one rule's value lists (origins / methods / headers).
const MAX_BUCKET_CORS_VALUES_PER_RULE: usize = 100;

/// HTTP methods a browser preflight can name.
const ALLOWED_BUCKET_CORS_METHODS: [&str; 5] = ["GET", "PUT", "POST", "DELETE", "HEAD"];

/// Refuse bucket CORS for a vendor whose S3 API does not implement it.
///
/// The capability table lives on the provider kind, so the console and the API
/// fail the same way instead of the operator discovering it through a vendor
/// `NotImplemented` after filling a form.
fn ensure_bucket_cors_supported(
    provider: &DriveStorageProvider,
) -> Result<BucketCorsApiSupport, (StatusCode, Json<ProblemDetail>)> {
    let support = provider.provider_kind.bucket_cors_api_support();
    if support.supported {
        return Ok(support);
    }
    Err(problem(
        StatusCode::CONFLICT,
        "bucket CORS is not available for this storage provider",
        format!(
            "{}; {}",
            support
                .unsupported_reason
                .unwrap_or("the vendor does not implement the S3 bucket CORS API"),
            support
                .unsupported_hint
                .unwrap_or("configure bucket CORS in the vendor console")
        ),
        SdkWorkResultCode::Conflict,
    ))
}

/// Read the CORS policy of one bucket on the vendor.
pub(crate) async fn get_storage_provider_bucket_cors(
    State(state): State<AdminStorageState>,
    Extension(ctx): Extension<DriveRequestContext>,
    Path(provider_id): Path<String>,
    Query(query): Query<ProviderBucketCorsQuery>,
) -> Result<
    StorageItemHttpResponse<BucketCorsConfigurationResponse>,
    (StatusCode, Json<ProblemDetail>),
> {
    let tenant_id = ctx.resolve_tenant_id()?;
    let provider = get_active_provider(&state, &tenant_id, &provider_id).await?;
    ensure_bucket_cors_supported(&provider)?;
    let bucket = resolve_object_bucket(&provider.bucket, query.bucket, "bucket")?;
    let region = resolve_object_region(query.region, "region")?;
    let object_store =
        build_bucket_store_for_provider_in_region(&state, &provider, region.as_deref()).await?;
    let result = object_store
        .get_bucket_cors(GetBucketCorsRequest {
            bucket: bucket.clone(),
        })
        .await
        .map_err(map_object_store_route_error)?;
    Ok(success_item(BucketCorsConfigurationResponse {
        provider_id,
        bucket: result.bucket,
        rules: result.rules.into_iter().map(cors_rule_response).collect(),
    }))
}

/// Replace the CORS policy of one bucket on the vendor.
///
/// An empty rule list removes the configuration: a browser-direct upload then
/// fails its preflight again, which is the honest result of asking for no
/// allowed origin rather than an empty configuration the vendor would reject.
pub(crate) async fn put_storage_provider_bucket_cors(
    State(state): State<AdminStorageState>,
    Extension(ctx): Extension<DriveRequestContext>,
    Path(provider_id): Path<String>,
    Query(query): Query<ProviderBucketCorsQuery>,
    Json(payload): Json<PutBucketCorsRequest>,
) -> Result<
    StorageItemHttpResponse<BucketCorsConfigurationResponse>,
    (StatusCode, Json<ProblemDetail>),
> {
    let operator_id = ctx.resolve_operator_id()?;
    let tenant_id = ctx.resolve_tenant_id()?;
    let provider = get_active_provider(&state, &tenant_id, &provider_id).await?;
    let support = ensure_bucket_cors_supported(&provider)?;
    let rules = normalize_cors_rules(payload.rules, support.max_rules)?;
    let bucket = resolve_object_bucket(&provider.bucket, query.bucket, "bucket")?;
    let region = resolve_object_region(query.region, "region")?;
    let object_store =
        build_bucket_store_for_provider_in_region(&state, &provider, region.as_deref()).await?;
    object_store
        .put_bucket_cors(PutBucketCorsCommand {
            bucket: bucket.clone(),
            rules: rules.clone(),
        })
        .await
        .map_err(map_object_store_route_error)?;
    record_storage_provider_audit(
        &state,
        admin_audit::storage_provider::BUCKET_CORS_UPDATED,
        &provider_id,
        &operator_id,
        &tenant_id,
    )
    .await?;
    Ok(success_item(BucketCorsConfigurationResponse {
        provider_id,
        bucket,
        rules: rules.into_iter().map(cors_rule_response).collect(),
    }))
}

fn cors_rule_response(rule: BucketCorsRule) -> BucketCorsRuleResponse {
    BucketCorsRuleResponse {
        id: rule.id,
        allowed_origins: rule.allowed_origins,
        allowed_methods: rule.allowed_methods,
        allowed_headers: rule.allowed_headers,
        expose_headers: rule.expose_headers,
        max_age_seconds: rule.max_age_seconds,
    }
}

/// Normalize and validate the rule set before it reaches the vendor.
///
/// Vendors validate the same document with a generic `MalformedXML`, which tells
/// an operator nothing. The checks here are the intersection every
/// S3-compatible vendor enforces, reported per field.
fn normalize_cors_rules(
    rules: Vec<BucketCorsRuleRequest>,
    vendor_max_rules: u16,
) -> Result<Vec<BucketCorsRule>, (StatusCode, Json<ProblemDetail>)> {
    let max_rules = usize::from(vendor_max_rules);
    if rules.len() > max_rules {
        return Err(validation_problem(format!(
            "at most {max_rules} CORS rules are supported by this storage vendor"
        )));
    }
    let mut normalized = Vec::with_capacity(rules.len());
    for (index, rule) in rules.into_iter().enumerate() {
        let allowed_origins = normalize_cors_values(
            rule.allowed_origins,
            &format!("rules[{index}].allowedOrigins"),
            true,
        )?;
        let allowed_methods = normalize_cors_methods(
            rule.allowed_methods,
            &format!("rules[{index}].allowedMethods"),
        )?;
        let allowed_headers = normalize_cors_values(
            rule.allowed_headers,
            &format!("rules[{index}].allowedHeaders"),
            false,
        )?;
        let expose_headers = normalize_cors_values(
            rule.expose_headers,
            &format!("rules[{index}].exposeHeaders"),
            false,
        )?;
        // The vendor models the preflight TTL as a signed 32-bit integer; a
        // larger value would be dropped by the adapter instead of stored, so it
        // is a validation error here rather than a silent change on save.
        if rule
            .max_age_seconds
            .is_some_and(|seconds| seconds > i32::MAX as u32)
        {
            return Err(validation_problem(format!(
                "rules[{index}].maxAgeSeconds must be at most {}",
                i32::MAX
            )));
        }
        let id = rule
            .id
            .map(|id| id.trim().to_string())
            .filter(|id| !id.is_empty());
        if id.as_ref().is_some_and(|id| id.chars().count() > 255) {
            return Err(validation_problem(format!(
                "rules[{index}].id must be at most 255 characters"
            )));
        }
        normalized.push(BucketCorsRule {
            id,
            allowed_origins,
            allowed_methods,
            allowed_headers,
            expose_headers,
            max_age_seconds: rule.max_age_seconds,
        });
    }
    Ok(normalized)
}

fn normalize_cors_values(
    values: Vec<String>,
    field_name: &str,
    required: bool,
) -> Result<Vec<String>, (StatusCode, Json<ProblemDetail>)> {
    if values.len() > MAX_BUCKET_CORS_VALUES_PER_RULE {
        return Err(validation_problem(format!(
            "{field_name} must contain at most {MAX_BUCKET_CORS_VALUES_PER_RULE} values"
        )));
    }
    let mut normalized: Vec<String> = Vec::with_capacity(values.len());
    for value in values {
        let value = value.trim();
        if value.is_empty() {
            continue;
        }
        if value.len() > 1024 {
            return Err(validation_problem(format!(
                "{field_name} values must be at most 1024 characters"
            )));
        }
        // Every S3-compatible vendor allows at most one `*` per origin/header
        // line (Aliyun, Tencent, Volcengine and Baidu all document it); a value
        // with two would be accepted here and rejected by the vendor's matcher.
        if value.matches('*').count() > 1 {
            return Err(validation_problem(format!(
                "{field_name} values may contain at most one '*' wildcard"
            )));
        }
        if !normalized.iter().any(|existing| existing == value) {
            normalized.push(value.to_string());
        }
    }
    if required && normalized.is_empty() {
        return Err(validation_problem(format!(
            "{field_name} must contain at least one value"
        )));
    }
    Ok(normalized)
}

fn normalize_cors_methods(
    methods: Vec<String>,
    field_name: &str,
) -> Result<Vec<String>, (StatusCode, Json<ProblemDetail>)> {
    let mut normalized: Vec<String> = Vec::with_capacity(methods.len());
    for method in methods {
        let method = method.trim().to_ascii_uppercase();
        if method.is_empty() {
            continue;
        }
        if !ALLOWED_BUCKET_CORS_METHODS.contains(&method.as_str()) {
            return Err(validation_problem(format!(
                "{field_name} supports only GET, PUT, POST, DELETE and HEAD"
            )));
        }
        if !normalized.iter().any(|existing| existing == &method) {
            normalized.push(method);
        }
    }
    if normalized.is_empty() {
        return Err(validation_problem(format!(
            "{field_name} must contain at least one method"
        )));
    }
    Ok(normalized)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rule(origins: &[&str], methods: &[&str]) -> BucketCorsRuleRequest {
        BucketCorsRuleRequest {
            id: None,
            allowed_origins: origins.iter().map(|value| (*value).to_string()).collect(),
            allowed_methods: methods.iter().map(|value| (*value).to_string()).collect(),
            allowed_headers: Vec::new(),
            expose_headers: Vec::new(),
            max_age_seconds: None,
        }
    }

    #[test]
    fn cors_rules_are_trimmed_deduplicated_and_methods_uppercased() {
        let normalized = normalize_cors_rules(
            vec![BucketCorsRuleRequest {
                id: Some("  desktop-upload  ".to_string()),
                allowed_origins: vec![
                    " dsh-app://app ".to_string(),
                    "dsh-app://app".to_string(),
                    "   ".to_string(),
                ],
                allowed_methods: vec!["put".to_string(), "PUT".to_string(), "get".to_string()],
                allowed_headers: vec!["*".to_string()],
                expose_headers: vec!["ETag".to_string()],
                max_age_seconds: Some(3600),
            }],
            100,
        )
        .expect("a well-formed rule set must be accepted");
        assert_eq!(normalized.len(), 1);
        assert_eq!(normalized[0].id.as_deref(), Some("desktop-upload"));
        assert_eq!(normalized[0].allowed_origins, vec!["dsh-app://app"]);
        assert_eq!(normalized[0].allowed_methods, vec!["PUT", "GET"]);
        assert_eq!(normalized[0].max_age_seconds, Some(3600));
    }

    #[test]
    fn cors_rule_without_an_origin_is_rejected_before_the_vendor_call() {
        let error = normalize_cors_rules(vec![rule(&["  "], &["PUT"])], 100)
            .expect_err("an origin-less rule would be rejected by the vendor anyway");
        assert_eq!(error.0, StatusCode::BAD_REQUEST);
    }

    #[test]
    fn cors_rule_with_an_unsupported_method_is_rejected() {
        let error = normalize_cors_rules(vec![rule(&["*"], &["PATCH"])], 100)
            .expect_err("a browser preflight cannot name PATCH");
        assert_eq!(error.0, StatusCode::BAD_REQUEST);
    }

    #[test]
    fn cors_rule_set_is_capped_at_the_vendor_limit() {
        let rules = vec![rule(&["*"], &["PUT"]); 101];
        let error =
            normalize_cors_rules(rules, 100).expect_err("S3-compatible vendors cap at 100 rules");
        assert_eq!(error.0, StatusCode::BAD_REQUEST);

        // Aliyun documents 20 rules; the console must stop at the same number
        // the vendor enforces instead of failing the save with `0034-00000006`.
        let rules = vec![rule(&["*"], &["PUT"]); 21];
        let error = normalize_cors_rules(rules, 20)
            .expect_err("Aliyun OSS caps a configuration at 20 rules");
        assert_eq!(error.0, StatusCode::BAD_REQUEST);
        assert_eq!(
            normalize_cors_rules(vec![rule(&["*"], &["PUT"]); 20], 20)
                .expect("20 rules fit the Aliyun ceiling")
                .len(),
            20
        );
    }

    #[test]
    fn cors_rule_id_is_bounded_before_the_vendor_call() {
        let mut overlong = rule(&["*"], &["PUT"]);
        overlong.id = Some("x".repeat(256));
        let error = normalize_cors_rules(vec![overlong], 100)
            .expect_err("the contract caps a rule id at 255 characters");
        assert_eq!(error.0, StatusCode::BAD_REQUEST);
    }

    #[test]
    fn cors_origin_with_more_than_one_wildcard_is_rejected() {
        // Aliyun/Volcengine/Baidu match at most one `*` per line; accepting two
        // here would hand the vendor a rule it silently never matches.
        let error = normalize_cors_rules(vec![rule(&["https://*.*.example.com"], &["PUT"])], 100)
            .expect_err("a two-wildcard origin is not supported by any vendor");
        assert_eq!(error.0, StatusCode::BAD_REQUEST);
    }
}
