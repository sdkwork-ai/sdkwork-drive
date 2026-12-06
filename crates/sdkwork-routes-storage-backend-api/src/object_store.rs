use crate::config::{AdminStorageConfig, DriveAdminStorageObjectStoreAdapter};
use crate::error::{
    map_object_store_route_error, map_provider_account_error, map_service_error, ProblemDetail,
};
use crate::state::AdminStorageState;
use axum::http::StatusCode;
use axum::Json;
use sdkwork_drive_object_runtime::build_local_store_for_provider;
use sdkwork_drive_storage_contract::{DriveObjectStore, DriveStorageCredentialSnapshot};
#[cfg(not(feature = "opendal-s3-plugin"))]
use sdkwork_drive_storage_contract::{DriveObjectStoreError, DriveObjectStoreErrorKind};
#[cfg(feature = "opendal-s3-plugin")]
use sdkwork_drive_storage_opendal::{
    OpendalS3DriveObjectStore, OpendalS3ProviderParts, OpendalS3StoreConfig,
};
use sdkwork_drive_storage_s3::{S3DriveObjectStore, S3StoreConfig};
use sdkwork_drive_workspace_service::domain::storage_provider::{
    DriveStorageProvider, DriveStorageProviderKind,
};
use sdkwork_drive_workspace_service::DriveServiceError;
use sdkwork_iam_provider_account_service::{
    resolve_bound_credential_material, CREDENTIAL_KIND_ACCESS_KEY_PAIR,
};

/// Resolve the credential material a provider currently operates with.
///
/// Account-backed providers never store credential material locally: the
/// reusable service-provider account is the single source, so the material is
/// decrypted from the account center on every store construction. An account
/// rotation therefore takes effect for every consumer at once, which is the
/// reason providers reference accounts instead of embedding per-consumer
/// credential copies.
///
/// The lookup goes through the *pinned-reference* path rather than the
/// `user -> tenant -> platform` walk: the provider already names its account,
/// so walking would be wrong. It also has to be a pinned lookup because a
/// platform-scope account lives in the platform tenant (`100001`), which is not
/// the provider's own tenant and would therefore never match a tenant-filtered
/// read. The reference is authorised as "platform-wide, or owned by the
/// provider's tenant"; the wider per-operator and per-scope check happens where
/// the reference is written ([`crate::provider_handlers`]).
pub(crate) async fn resolve_provider_credentials(
    state: &AdminStorageState,
    provider: &DriveStorageProvider,
) -> Result<Option<DriveStorageCredentialSnapshot>, (StatusCode, Json<ProblemDetail>)> {
    let Some(account_id) = provider.provider_account_id.as_deref() else {
        return Ok(None);
    };
    let material = resolve_bound_credential_material(
        &state.pool,
        &provider.tenant_id,
        None,
        account_id,
        Some(CREDENTIAL_KIND_ACCESS_KEY_PAIR),
    )
    .await
    .map_err(map_provider_account_error)?;
    match (
        material.access_key_id,
        material.secret_access_key,
        material.session_token,
    ) {
        (Some(access_key_id), Some(secret_access_key), session_token) => {
            Ok(Some(DriveStorageCredentialSnapshot {
                access_key_id,
                secret_access_key,
                session_token,
            }))
        }
        _ => Err(map_service_error(DriveServiceError::Conflict(
            "provider account carries no usable access-key-pair credential for object storage"
                .to_string(),
        ))),
    }
}

/// Build the store a request operates on.
///
/// `bucket_region` is the region the *bucket being addressed* lives in, when the
/// caller knows it (the bucket inventory reports it per row). The bucket
/// inventory is an account-level read that spans regions, so the bucket an
/// operator picked can live somewhere other than the region the provider
/// configuration was written for; asking that bucket's own endpoint is each
/// vendor's standard rule (see [`S3StoreConfig::endpoint_for_region`]).
/// `None` — and any region the vendor's endpoint convention cannot express —
/// keeps addressing exactly what the configuration stores.
pub(crate) async fn build_object_store_for_provider(
    state: &AdminStorageState,
    provider: &DriveStorageProvider,
    bucket_region: Option<&str>,
) -> Result<Box<dyn DriveObjectStore>, (StatusCode, Json<ProblemDetail>)> {
    // Local filesystem rows speak the on-disk protocol, not S3; they are
    // served by the same store builder the object runtime uses so bucket and
    // file management stay available for every catalog kind.
    if matches!(
        provider.provider_kind,
        DriveStorageProviderKind::LocalFilesystem
    ) {
        let store =
            build_local_store_for_provider(provider).map_err(map_object_store_route_error)?;
        return Ok(Box::new(store));
    }
    if !provider_supports_s3_object_store(&provider.provider_kind) {
        return Err(map_service_error(DriveServiceError::Conflict(
            "storage provider does not support s3-compatible object store operations".to_string(),
        )));
    }
    let credentials = resolve_provider_credentials(state, provider).await?;
    let service_instance_id = provider_ibm_service_instance_id(state, provider).await?;

    match state.config.object_store_adapter {
        DriveAdminStorageObjectStoreAdapter::AwsSdkS3 => {
            let boxed: Box<dyn DriveObjectStore> = Box::new(
                build_aws_sdk_object_store(
                    provider,
                    credentials.as_ref(),
                    bucket_region,
                    service_instance_id.as_deref(),
                )
                .await?,
            );
            Ok(boxed)
        }
        DriveAdminStorageObjectStoreAdapter::OpendalS3 => {
            build_opendal_object_store_for_provider(&state.config, provider, credentials.as_ref())
                .await
        }
    }
}

pub(crate) async fn build_full_s3_object_store_for_provider(
    state: &AdminStorageState,
    provider: &DriveStorageProvider,
) -> Result<S3DriveObjectStore, (StatusCode, Json<ProblemDetail>)> {
    build_full_s3_object_store_for_provider_in_region(state, provider, None).await
}

/// Same as [`build_full_s3_object_store_for_provider`], addressed to the region
/// the target bucket reports.
///
/// Bucket-scoped administration (object browsing, CORS) can address a bucket the
/// account inventory surfaced from another region; only that bucket's own
/// regional endpoint can answer for it.
pub(crate) async fn build_full_s3_object_store_for_provider_in_region(
    state: &AdminStorageState,
    provider: &DriveStorageProvider,
    bucket_region: Option<&str>,
) -> Result<S3DriveObjectStore, (StatusCode, Json<ProblemDetail>)> {
    if !provider_supports_s3_object_store(&provider.provider_kind) {
        return Err(map_service_error(DriveServiceError::Conflict(
            "storage provider does not support s3-compatible object store operations".to_string(),
        )));
    }
    let credentials = resolve_provider_credentials(state, provider).await?;
    let service_instance_id = provider_ibm_service_instance_id(state, provider).await?;
    build_aws_sdk_object_store(
        provider,
        credentials.as_ref(),
        bucket_region,
        service_instance_id.as_deref(),
    )
    .await
}

/// Build the store the **bucket plane** (list / head / create / delete bucket)
/// operates through.
///
/// Bucket administration is an account-plane operation and deliberately does
/// not follow the selected object adapter: the optional OpenDAL S3 plugin owns
/// object reads and writes only, and its store answers `not_supported` for
/// every bucket call (`list_buckets` among them). Routing these routes through
/// `build_object_store_for_provider` therefore 409s the whole bucket console
/// whenever that adapter is selected — the regression the bucket routes guard
/// against. The full S3 store serves the plane for S3-compatible kinds;
/// local filesystem rows keep the on-disk protocol so bucket management stays
/// available for every catalogued kind.
pub(crate) async fn build_bucket_store_for_provider(
    state: &AdminStorageState,
    provider: &DriveStorageProvider,
) -> Result<Box<dyn DriveObjectStore>, (StatusCode, Json<ProblemDetail>)> {
    build_bucket_store_for_provider_in_region(state, provider, None).await
}

/// Bucket plane store addressed to a specific bucket's region.
///
/// The CORS routes configure the row the operator clicked, which the account
/// inventory may have surfaced from a region other than the provider
/// configuration's; the endpoint must follow the bucket.
pub(crate) async fn build_bucket_store_for_provider_in_region(
    state: &AdminStorageState,
    provider: &DriveStorageProvider,
    bucket_region: Option<&str>,
) -> Result<Box<dyn DriveObjectStore>, (StatusCode, Json<ProblemDetail>)> {
    if matches!(
        provider.provider_kind,
        DriveStorageProviderKind::LocalFilesystem
    ) {
        let store =
            build_local_store_for_provider(provider).map_err(map_object_store_route_error)?;
        return Ok(Box::new(store));
    }
    let boxed: Box<dyn DriveObjectStore> = Box::new(
        build_full_s3_object_store_for_provider_in_region(state, provider, bucket_region).await?,
    );
    Ok(boxed)
}

async fn build_aws_sdk_object_store(
    provider: &DriveStorageProvider,
    credentials: Option<&DriveStorageCredentialSnapshot>,
    bucket_region: Option<&str>,
    service_instance_id: Option<&str>,
) -> Result<S3DriveObjectStore, (StatusCode, Json<ProblemDetail>)> {
    let mut config = match credentials {
        Some(credentials) => S3StoreConfig::from_provider_parts_with_credentials(
            provider.provider_kind.as_str(),
            &provider.endpoint_url,
            provider.region.as_deref(),
            &provider.bucket,
            provider.path_style,
            credentials.clone(),
            Some(provider.strict_tls),
        )
        .map_err(map_object_store_route_error)?,
        None => S3StoreConfig::from_provider_parts(
            provider.provider_kind.as_str(),
            &provider.endpoint_url,
            provider.region.as_deref(),
            &provider.bucket,
            provider.path_style,
            provider.credential_ref.as_deref(),
            Some(provider.strict_tls),
        )
        .map_err(map_object_store_route_error)?,
    };
    // The provider configuration's write defaults are part of the store, not of
    // the request: every object write (single or multipart) must carry the
    // operator's SSE mode and storage class. They were previously displayed and
    // persisted but never reached the AWS SDK adapter.
    config = config.with_object_defaults(
        provider.server_side_encryption_mode.as_deref(),
        provider.default_storage_class.as_deref(),
    );
    // 存储桶跨地域：账号级清单给出的地域决定这个桶该问哪个端点，端点由厂商自己的
    // 命名规范推出来（见 `S3StoreConfig::endpoint_for_region`）。推不出来时保持配置
    // 原样——代理、私有网关、单端点厂商都不受影响。
    if let Some(region) = bucket_region {
        if let Some(endpoint) = config.endpoint_for_region(region) {
            config.endpoint = Some(endpoint);
            config.region = region.trim().to_string();
            config.validate().map_err(map_object_store_route_error)?;
        }
    }
    config = config.with_service_instance_id(service_instance_id);
    S3DriveObjectStore::new(config)
        .await
        .map_err(map_object_store_route_error)
}

/// IBM COS's account identity is the service instance ID. The account center
/// stores it in `external_account_id`, the same generic slot the Tencent APPID
/// uses; it is attached only for IBM providers.
async fn provider_ibm_service_instance_id(
    state: &AdminStorageState,
    provider: &DriveStorageProvider,
) -> Result<Option<String>, (StatusCode, Json<ProblemDetail>)> {
    if !matches!(provider.provider_kind, DriveStorageProviderKind::IbmCos) {
        return Ok(None);
    }
    let Some(account_id) = provider.provider_account_id.as_deref() else {
        return Ok(None);
    };
    let account = sdkwork_iam_provider_account_service::load_bound_account(
        &state.pool,
        &provider.tenant_id,
        None,
        account_id,
    )
    .await
    .map_err(map_provider_account_error)?;
    Ok(account.external_account_id)
}

#[cfg(feature = "opendal-s3-plugin")]
async fn build_opendal_object_store_for_provider(
    _config: &AdminStorageConfig,
    provider: &DriveStorageProvider,
    credentials: Option<&DriveStorageCredentialSnapshot>,
) -> Result<Box<dyn DriveObjectStore>, (StatusCode, Json<ProblemDetail>)> {
    let store = OpendalS3DriveObjectStore::new(
        OpendalS3StoreConfig::from_provider_parts(OpendalS3ProviderParts {
            provider_kind: provider.provider_kind.as_str(),
            endpoint_url: &provider.endpoint_url,
            region: provider.region.as_deref(),
            default_bucket: &provider.bucket,
            force_path_style: Some(provider.path_style),
            credential_ref: provider.credential_ref.as_deref(),
            credentials,
            root: None,
            server_side_encryption: provider.server_side_encryption_mode.as_deref(),
            default_storage_class: provider.default_storage_class.as_deref(),
            strict_tls_override: Some(provider.strict_tls),
        })
        .map_err(map_object_store_route_error)?,
    )
    .map_err(map_object_store_route_error)?;
    let boxed: Box<dyn DriveObjectStore> = Box::new(store);
    Ok(boxed)
}

#[cfg(not(feature = "opendal-s3-plugin"))]
async fn build_opendal_object_store_for_provider(
    _config: &AdminStorageConfig,
    _provider: &DriveStorageProvider,
    _credentials: Option<&DriveStorageCredentialSnapshot>,
) -> Result<Box<dyn DriveObjectStore>, (StatusCode, Json<ProblemDetail>)> {
    Err(map_object_store_route_error(DriveObjectStoreError::new(
        DriveObjectStoreErrorKind::NotSupported,
        "OpenDAL S3 plugin is not enabled; build sdkwork-routes-storage-backend-api with the opendal-s3-plugin feature to use this adapter",
    )))
}

/// Whether this kind is served by the S3 object store.
///
/// Delegates to the contract so a newly catalogued vendor is covered the moment
/// it is added there, instead of needing a second edit here.
pub(crate) fn provider_supports_s3_object_store(provider_kind: &DriveStorageProviderKind) -> bool {
    provider_kind.is_s3_compatible()
}
