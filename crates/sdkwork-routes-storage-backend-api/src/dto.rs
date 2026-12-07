use sdkwork_drive_storage_contract::DriveObjectHeaders;
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct CreateStorageProviderRequest {
    pub(crate) id: String,
    pub(crate) provider_kind: String,
    pub(crate) name: String,
    pub(crate) endpoint_url: String,
    pub(crate) region: Option<String>,
    pub(crate) bucket: String,
    pub(crate) path_style: Option<bool>,
    pub(crate) strict_tls: Option<bool>,
    pub(crate) credential_ref: Option<String>,
    pub(crate) provider_account_id: Option<String>,
    pub(crate) server_side_encryption_mode: Option<String>,
    pub(crate) default_storage_class: Option<String>,
    pub(crate) status: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct UpdateStorageProviderRequest {
    pub(crate) name: Option<String>,
    pub(crate) endpoint_url: Option<String>,
    pub(crate) region: Option<String>,
    pub(crate) bucket: Option<String>,
    pub(crate) path_style: Option<bool>,
    pub(crate) strict_tls: Option<bool>,
    pub(crate) credential_ref: Option<String>,
    pub(crate) provider_account_id: Option<String>,
    pub(crate) server_side_encryption_mode: Option<String>,
    pub(crate) default_storage_class: Option<String>,
    pub(crate) status: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct RotateStorageProviderCredentialRequest {
    pub(crate) credential_ref: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct SetStorageProviderKindEnabledRequest {
    pub(crate) enabled: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ListStorageProvidersQuery {
    /// Stored provider kind, or `custom` for the whole `custom:<vendor>` family.
    ///
    /// Declared on the list operation itself so the filter composes with the
    /// cursor window: filtering a page after it was fetched cannot answer for a
    /// kind whose row sits on a later page.
    ///
    /// Spelled `provider_kind` on the wire, like `page_size` and `cursor`:
    /// multi-word query parameters are lower_snake_case (`API_SPEC.md` §13), and
    /// a new filter must not add another camelCase alias.
    #[serde(rename = "provider_kind")]
    pub(crate) provider_kind: Option<String>,
    pub(crate) status: Option<String>,
    #[serde(rename = "page_size")]
    pub(crate) page_size: Option<i64>,
    #[serde(rename = "cursor")]
    pub(crate) page_token: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DefaultStorageProviderBindingQuery {
    pub(crate) space_id: Option<String>,
    pub(crate) space_type: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ListStorageProviderBindingsQuery {
    pub(crate) space_id: Option<String>,
    pub(crate) provider_id: Option<String>,
    pub(crate) lifecycle_status: Option<String>,
    /// Restrict the list to one resolution step (`tenant`, `space`, `space_type`).
    ///
    /// A console that renders one section per step has to read that step's rows
    /// as a set: the unfiltered list is ordered space → space type → tenant, so a
    /// tenant with enough space-scoped bindings pushes the space-type rows past
    /// the first page and the page then renders them as unbound.
    ///
    /// Spelled `binding_scope` on the wire, like `page_size` and `cursor`:
    /// multi-word query parameters are lower_snake_case (`API_SPEC.md` §13).
    #[serde(rename = "binding_scope")]
    pub(crate) binding_scope: Option<String>,
    #[serde(rename = "page_size")]
    pub(crate) page_size: Option<i64>,
    #[serde(rename = "cursor")]
    pub(crate) page_token: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct DeleteDefaultStorageProviderBindingQuery {
    pub(crate) space_id: Option<String>,
    pub(crate) space_type: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct SetDefaultStorageProviderBindingRequest {
    pub(crate) space_id: Option<String>,
    pub(crate) space_type: Option<String>,
    pub(crate) provider_id: String,
    pub(crate) storage_root_prefix: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ListProviderBucketsQuery {
    #[serde(rename = "page_size")]
    pub(crate) page_size: Option<i64>,
    #[serde(rename = "cursor")]
    pub(crate) page_token: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ListProviderObjectsQuery {
    /// 目标存储桶覆盖。缺省时读到的是服务商配置里设定的存储桶。
    ///
    /// 管理员在存储桶列表里点开的是厂商账号下的任意一个桶，而不是配置里那一个，
    /// 所以对象平面必须能按请求指定桶；凭证仍然来自该服务商配置。
    pub(crate) bucket: Option<String>,
    /// 该存储桶所在的地域（账号级桶清单里每一行自带）。
    ///
    /// 有了它，端点才按厂商自己的规范落到这个桶所在地域，而不是配置里写的那个地域；
    /// 缺省或厂商规范表达不出来时，仍然用配置里的端点。
    pub(crate) region: Option<String>,
    pub(crate) prefix: Option<String>,
    pub(crate) delimiter: Option<String>,
    #[serde(rename = "cursor")]
    pub(crate) page_token: Option<String>,
    #[serde(rename = "page_size")]
    pub(crate) page_size: Option<u16>,
}

/// 单对象路由（head / delete / content read / content write）的存储桶覆盖。
///
/// 这些路径参数里没有桶，只有对象 key，所以桶只能走查询参数。
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderObjectBucketQuery {
    pub(crate) bucket: Option<String>,
    /// 该存储桶所在地域，语义与 [`ListProviderObjectsQuery::region`] 相同。
    pub(crate) region: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct CopyProviderObjectRequest {
    pub(crate) source_object_key: String,
    pub(crate) destination_object_key: String,
    pub(crate) source_bucket: Option<String>,
    pub(crate) destination_bucket: Option<String>,
    /// 目标桶所在地域。服务端复制是在目标端点发起的，所以由它决定本次请求的端点；
    /// 桶内复制（源桶缺省）与同地域跨桶复制都被它覆盖。
    pub(crate) region: Option<String>,
    pub(crate) metadata_directive: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageProviderResponse {
    pub(crate) id: String,
    pub(crate) provider_kind: String,
    pub(crate) name: String,
    pub(crate) endpoint_url: String,
    pub(crate) region: Option<String>,
    pub(crate) bucket: String,
    pub(crate) path_style: bool,
    pub(crate) strict_tls: bool,
    pub(crate) credential_ref: Option<String>,
    pub(crate) provider_account_id: Option<String>,
    pub(crate) server_side_encryption_mode: Option<String>,
    pub(crate) default_storage_class: Option<String>,
    pub(crate) status: String,
    /// `API_SPEC.md` §13.6: int64 crosses the wire as a decimal string so the
    /// generated Go/Rust/Java SDKs (which type it as `string`) can decode it.
    /// Serializing it as a JSON number makes those SDKs fail the whole response.
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) version: i64,
    pub(crate) credential_configured: bool,
}

/// One built-in provider kind a bootstrap run settled.
///
/// The two booleans are the point of the row: `account_created` and
/// `credential_seeded` distinguish "this run filled the gap" from "something was
/// already here and was deliberately left alone", which is what an operator
/// needs in order to trust that re-running the bootstrap cannot have replaced
/// keys they had already entered.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageProviderAccountDefaultResponse {
    pub(crate) provider_kind: String,
    pub(crate) provider_id: String,
    pub(crate) provider_created: bool,
    /// Absent for a credential-free kind (`local_filesystem`).
    pub(crate) vendor_code: Option<String>,
    /// The account-center account the provider is bound to; absent for a
    /// credential-free kind.
    pub(crate) provider_account_id: Option<String>,
    pub(crate) account_code: Option<String>,
    pub(crate) account_created: bool,
    pub(crate) credential_seeded: bool,
    /// The vendor's own credential-field vocabulary, so the console labels the
    /// key pair the way that vendor does (`SecretId`/`SecretKey` for Tencent,
    /// `AK`/`SK` for Huawei, …). Absent for a credential-free kind, which has no
    /// key pair to label.
    ///
    /// The bootstrap knows this because it also writes the placeholder pair; a
    /// second hand-maintained table in the console would drift from it.
    pub(crate) credential_fields: Option<VendorCredentialFieldResponse>,
    /// The encryption modes and storage classes this vendor accepts, in the
    /// contract's preference order, so the console's dropdowns offer the same
    /// values the server would accept instead of a second hand-maintained list.
    ///
    /// Absent for a credential-free kind (`local_filesystem`), which exposes
    /// neither control. An empty vector means "this vendor offers no choice",
    /// which the console renders as a hidden control rather than a fabricated
    /// tier the store would reject.
    pub(crate) vendor_capabilities: Option<VendorCapabilityDefaultsResponse>,
}

/// Per-vendor capability vocabulary carried by the bootstrap response.
///
/// This is the wire form of the contract's `supported_sse_modes()` /
/// `supported_storage_classes()`; it exists so the console's editor dropdowns
/// and the server's `capabilities` handler read one table instead of two.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct VendorCapabilityDefaultsResponse {
    /// Accepted `x-cos-server-side-encryption` (and S3 equivalents), `[0]` being
    /// the default a fresh configuration should carry.
    pub(crate) server_side_encryption_modes: Vec<String>,
    /// Accepted storage classes, `[0]` being the vendor's standard tier.
    pub(crate) storage_classes: Vec<String>,
}

/// Vendor credential-field labels carried by the bootstrap response.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct VendorCredentialFieldResponse {
    /// Label for the public half of the key pair.
    pub(crate) access_key_label: String,
    /// Label for the private half of the key pair.
    pub(crate) secret_key_label: String,
    /// Vendor-namespaced environment variables an operator may prefer over a
    /// literal pair, mirrored from the console's own defaults.
    pub(crate) default_env_access_key: String,
    pub(crate) default_env_secret_key: String,
    /// Console deep link where the operator mints the key pair.
    pub(crate) console_url: String,
}

/// Reusable service-provider account projected for the storage admin console.
///
/// This is a read-only reference view of the platform account center row
/// (`iam_provider_account`); the storage plane never exposes credential
/// material, only whether an active credential exists.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageProviderAccountResponse {
    pub(crate) id: String,
    /// `platform` | `tenant` | `user`.
    pub(crate) scope_type: String,
    /// Present only for `user`-scoped accounts.
    pub(crate) owner_user_id: Option<String>,
    /// Whether this account is its scope's default for the vendor +
    /// environment, i.e. what a consumer gets without naming an account.
    pub(crate) is_default: bool,
    pub(crate) vendor_code: String,
    pub(crate) account_code: String,
    pub(crate) display_name: String,
    pub(crate) account_type: String,
    pub(crate) environment: String,
    pub(crate) external_account_id: Option<String>,
    pub(crate) capability_codes: Vec<String>,
    pub(crate) region_code: Option<String>,
    pub(crate) status: String,
    pub(crate) credential_configured: bool,
    pub(crate) credential_count: i64,
    pub(crate) version: i64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ListStorageProviderAccountsQuery {
    pub(crate) vendor_code: Option<String>,
    pub(crate) status: Option<String>,
    pub(crate) search: Option<String>,
    pub(crate) capability_code: Option<String>,
    /// Narrow the list to one scope: `platform` | `tenant` | `user`.
    pub(crate) scope_type: Option<String>,
    /// Narrow the list to one owner. Only honoured together with
    /// `scopeType=user`, and only when the caller owns it.
    pub(crate) owner_user_id: Option<String>,
    /// Convenience switch for "my own accounts": pins the list to the caller's
    /// personal `user` scope without having to know its own user id.
    pub(crate) mine: Option<bool>,
    /// Whether platform-wide accounts are included. Defaults to `true` so the
    /// console shows the global defaults a tenant can reuse.
    pub(crate) include_platform: Option<bool>,
    #[serde(rename = "page_size")]
    pub(crate) page_size: Option<i64>,
    #[serde(rename = "cursor")]
    pub(crate) page_token: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct CreateStorageProviderAccountRequest {
    pub(crate) display_name: String,
    pub(crate) vendor_code: String,
    pub(crate) account_code: String,
    pub(crate) account_type: Option<String>,
    pub(crate) environment: Option<String>,
    pub(crate) external_account_id: Option<String>,
    pub(crate) region_code: Option<String>,
    /// `platform` (platform operators only) | `tenant` (default) | `user`.
    pub(crate) scope_type: Option<String>,
    /// Only meaningful with `scopeType=user`; defaults to the caller. Naming
    /// somebody else's user id is rejected.
    pub(crate) owner_user_id: Option<String>,
    /// Make this account its scope's default for the vendor + environment.
    pub(crate) is_default: Option<bool>,
    pub(crate) access_key_id: String,
    pub(crate) secret_access_key: String,
    pub(crate) session_token: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageProviderCapabilitiesResponse {
    pub(crate) provider_id: String,
    pub(crate) provider_kind: String,
    pub(crate) supports_multipart_upload: bool,
    pub(crate) supports_presigned_upload_part: bool,
    pub(crate) supports_presigned_download: bool,
    pub(crate) supports_server_side_encryption: bool,
    pub(crate) supports_storage_class: bool,
    pub(crate) supports_credential_rotation: bool,
    /// Whether the vendor implements the S3 bucket CORS API.
    pub(crate) supports_bucket_cors: bool,
    /// Vendor's documented CORS rule ceiling (`0` when unsupported).
    pub(crate) bucket_cors_max_rules: u16,
    pub(crate) supported_server_side_encryption_modes: Vec<String>,
    pub(crate) supported_storage_classes: Vec<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageProviderKindResponse {
    pub(crate) provider_kind: String,
    pub(crate) display_name: String,
    pub(crate) enabled: bool,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) sort_order: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) version: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) config_count: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct TestStorageProviderResponse {
    pub(crate) provider_id: String,
    pub(crate) reachable: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderBucketResponse {
    pub(crate) provider_id: String,
    pub(crate) bucket: String,
    pub(crate) exists: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderBucketListItemResponse {
    pub(crate) bucket: String,
    pub(crate) configured: bool,
    /// Whether the vendor inventory actually contains the bucket.
    ///
    /// The configured bucket is always listed, even before it exists, so the
    /// console can offer the one-click initialization that creates it.
    pub(crate) exists: bool,
    #[serde(with = "sdkwork_utils_rust::serde_int64::option")]
    pub(crate) creation_date_epoch_ms: Option<i64>,
    /// 厂商为该桶报告的地域。桶清单是账号级读取，地域属于每一行，而不是配置。
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) region: Option<String>,
}

/// Optional controls for the one-click provider initialization.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct InitializeStorageProviderRequest {
    /// Re-point every active logical bucket (and the legacy tenant fallback) at
    /// this provider after the readiness probe passes.
    pub(crate) adopt_as_default: Option<bool>,
}

/// Result of the one-click provider initialization.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageProviderInitializeResponse {
    pub(crate) provider_id: String,
    pub(crate) bucket: String,
    /// The configured bucket was created by this run.
    pub(crate) bucket_created: bool,
    /// The bucket is known to exist after the run (created or already present).
    pub(crate) bucket_verified: bool,
    /// A tenant default binding was created by this run.
    pub(crate) default_binding_created: bool,
    /// The logical bucket/business binding plane was created by this run.
    pub(crate) logical_plane_created: bool,
    /// The logical plane and tenant fallback now route to this provider.
    pub(crate) routing_switched: bool,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) logical_bucket_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) business_binding_count: i64,
    /// A probe object was written with the configured account.
    pub(crate) object_write_verified: bool,
    /// The probe object was read back with the expected bytes.
    pub(crate) object_read_verified: bool,
    /// The probe object was deleted.
    pub(crate) object_delete_verified: bool,
    /// A multipart upload was created and aborted.
    pub(crate) multipart_verified: bool,
    /// A presigned upload-part URL was signed.
    pub(crate) presigned_upload_verified: bool,
    /// A presigned download URL was signed.
    pub(crate) presigned_download_verified: bool,
    /// Every operation Drive storage workflows depend on passed.
    pub(crate) ready: bool,
    /// Provider the tenant logical plane currently routes to, when one exists.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) routing_provider_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) readiness_error: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderBucketMutationResponse {
    pub(crate) provider_id: String,
    pub(crate) bucket: String,
    pub(crate) changed: bool,
}

/// Bucket-scoped query shared by the CORS routes.
///
/// The bucket the operator is configuring is the row they clicked, not
/// necessarily the provider's configured bucket; `region` follows the same rule
/// as object browsing, because the bucket inventory spans regions and only the
/// bucket's own endpoint can answer for it.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderBucketCorsQuery {
    pub(crate) bucket: Option<String>,
    pub(crate) region: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct BucketCorsRuleRequest {
    pub(crate) id: Option<String>,
    pub(crate) allowed_origins: Vec<String>,
    pub(crate) allowed_methods: Vec<String>,
    #[serde(default)]
    pub(crate) allowed_headers: Vec<String>,
    #[serde(default)]
    pub(crate) expose_headers: Vec<String>,
    pub(crate) max_age_seconds: Option<u32>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct PutBucketCorsRequest {
    pub(crate) rules: Vec<BucketCorsRuleRequest>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct BucketCorsRuleResponse {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) id: Option<String>,
    pub(crate) allowed_origins: Vec<String>,
    pub(crate) allowed_methods: Vec<String>,
    pub(crate) allowed_headers: Vec<String>,
    pub(crate) expose_headers: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) max_age_seconds: Option<u32>,
}

/// Current (or just saved) CORS configuration of one bucket.
///
/// The mutation answers with the same shape as the read so the console can
/// render exactly what the vendor now stores instead of echoing local state.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct BucketCorsConfigurationResponse {
    pub(crate) provider_id: String,
    pub(crate) bucket: String,
    pub(crate) rules: Vec<BucketCorsRuleResponse>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderObjectResponse {
    pub(crate) provider_id: String,
    pub(crate) bucket: String,
    pub(crate) object_kind: String,
    pub(crate) object_key: String,
    #[serde(with = "sdkwork_utils_rust::serde_uint64")]
    pub(crate) content_length: u64,
    pub(crate) content_type: Option<String>,
    pub(crate) etag: Option<String>,
    pub(crate) version_id: Option<String>,
    pub(crate) storage_class: Option<String>,
    /// 契约把 `lastModifiedEpochMs` 声明为 int64 字符串（`API_SPEC.md` §13.6）：生成的 Go/Rust/Java
    /// SDK 按字符串反序列化，直接序列化成数字会让它们在解析这一条响应时失败。
    #[serde(with = "sdkwork_utils_rust::serde_int64::option")]
    pub(crate) last_modified_epoch_ms: Option<i64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderObjectMutationResponse {
    pub(crate) provider_id: String,
    pub(crate) bucket: String,
    pub(crate) object_key: String,
    pub(crate) changed: bool,
}

/// 对象内容读取响应：内容以 base64 传输（任意字节安全），配套大小与校验和。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderObjectContentResponse {
    pub(crate) provider_id: String,
    pub(crate) bucket: String,
    pub(crate) object_key: String,
    pub(crate) content_type: Option<String>,
    #[serde(with = "sdkwork_utils_rust::serde_uint64")]
    pub(crate) size_bytes: u64,
    pub(crate) encoding: String,
    pub(crate) content: String,
    pub(crate) checksum_sha256: String,
}

/// 对象内容写入请求：`encoding` 为 `utf8`（默认）或 `base64`；
/// `object_key` 以 `/` 结尾且内容为空时创建目录占位对象。
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct UpdateProviderObjectContentRequest {
    pub(crate) content: String,
    pub(crate) encoding: Option<String>,
    pub(crate) content_type: Option<String>,
}

/// 分片上传开启请求。
///
/// 单次内容接口（8 MiB）之外的对象的入口：先开启拿到 `uploadId`，再按分片签发直传 URL，
/// 最后完成或中止。`content_type` 会签进每个分片授权，客户端必须原样回放。
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct CreateProviderObjectMultipartUploadRequest {
    pub(crate) object_key: String,
    pub(crate) content_type: Option<String>,
    pub(crate) checksum_sha256_hex: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderObjectMultipartUploadResponse {
    pub(crate) provider_id: String,
    pub(crate) bucket: String,
    pub(crate) object_key: String,
    pub(crate) upload_id: String,
}

/// 分片授权签发请求：`part_numbers` 是客户端"这一批要并发上传"的分片号。
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct PresignProviderObjectUploadPartsRequest {
    pub(crate) object_key: String,
    pub(crate) upload_id: String,
    pub(crate) part_numbers: Vec<u16>,
    pub(crate) expires_in_seconds: Option<u32>,
}

/// 单个分片的直传授权。
///
/// `headers` 是签名的一部分：客户端必须一字不差地带上，否则厂商返回 403（内容类型、
/// 服务端加密相关的头都在里面）。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderObjectUploadPartGrantResponse {
    pub(crate) part_number: u16,
    pub(crate) method: String,
    pub(crate) url: String,
    pub(crate) headers: DriveObjectHeaders,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) expires_at_epoch_ms: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderObjectUploadPartGrantsResponse {
    pub(crate) provider_id: String,
    pub(crate) bucket: String,
    pub(crate) object_key: String,
    pub(crate) upload_id: String,
    pub(crate) parts: Vec<ProviderObjectUploadPartGrantResponse>,
}

/// 单个对象的预签名下载授权请求。
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct PresignProviderObjectDownloadRequest {
    pub(crate) object_key: String,
    pub(crate) expires_in_seconds: Option<u32>,
}

/// 单个对象的预签名下载授权。
///
/// `headers` 是签名的一部分，客户端必须原样带上；`url` 指向厂商，字节不回本服务。
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProviderObjectDownloadGrantResponse {
    pub(crate) provider_id: String,
    pub(crate) bucket: String,
    pub(crate) object_key: String,
    pub(crate) method: String,
    pub(crate) url: String,
    pub(crate) headers: DriveObjectHeaders,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) expires_at_epoch_ms: i64,
}

/// 完成分片上传时提交的一个分片：厂商返回的 ETag + 分片号。
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct CompletedProviderObjectUploadPartRequest {
    pub(crate) part_number: u16,
    pub(crate) etag: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct CompleteProviderObjectMultipartUploadRequest {
    pub(crate) object_key: String,
    pub(crate) upload_id: String,
    pub(crate) parts: Vec<CompletedProviderObjectUploadPartRequest>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct AbortProviderObjectMultipartUploadRequest {
    pub(crate) object_key: String,
    pub(crate) upload_id: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageProviderBindingResponse {
    pub(crate) id: String,
    pub(crate) tenant_id: String,
    pub(crate) space_id: Option<String>,
    pub(crate) provider_id: String,
    pub(crate) binding_scope: String,
    pub(crate) purpose: String,
    pub(crate) storage_root_prefix: String,
    pub(crate) lifecycle_status: String,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) version: i64,
    pub(crate) storage_provider: StorageProviderResponse,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ListStorageLogicalBucketsQuery {
    #[serde(rename = "page_size")]
    pub(crate) page_size: Option<i64>,
    #[serde(rename = "cursor")]
    pub(crate) page_token: Option<String>,
}

/// One logical bucket plus the provider configuration currently resolved for it.
///
/// `provider_id`/`storage_root_prefix` are absent until an operator (or the
/// default seed) binds the logical bucket to a provider. Business routes never
/// depend on that provider directly, so moving to another vendor is one update
/// here and every business follows.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageLogicalBucketResponse {
    pub(crate) id: String,
    pub(crate) tenant_id: String,
    pub(crate) bucket_key: String,
    pub(crate) display_name: String,
    pub(crate) object_prefix: String,
    pub(crate) lifecycle_status: String,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) version: i64,
    pub(crate) provider_id: Option<String>,
    pub(crate) provider_binding_id: Option<String>,
    pub(crate) storage_root_prefix: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct UpdateStorageLogicalBucketRequest {
    pub(crate) display_name: Option<String>,
    pub(crate) object_prefix: Option<String>,
    pub(crate) lifecycle_status: Option<String>,
    pub(crate) provider_id: Option<String>,
    pub(crate) storage_root_prefix: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ListBusinessStorageBindingsQuery {
    #[serde(rename = "scope_type")]
    pub(crate) scope_type: Option<String>,
    #[serde(rename = "page_size")]
    pub(crate) page_size: Option<i64>,
    #[serde(rename = "cursor")]
    pub(crate) page_token: Option<String>,
}

/// One business scope bound to a logical bucket, with the provider the former
/// currently resolves to (read-only projection for the console).
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct BusinessStorageBindingResponse {
    pub(crate) id: String,
    pub(crate) tenant_id: String,
    pub(crate) scope_type: String,
    pub(crate) scope_id: String,
    pub(crate) logical_bucket_id: String,
    pub(crate) logical_bucket_key: String,
    pub(crate) logical_bucket_name: String,
    pub(crate) write_prefix: String,
    pub(crate) lifecycle_status: String,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) version: i64,
    pub(crate) provider_id: Option<String>,
    pub(crate) storage_root_prefix: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct UpdateBusinessStorageBindingRequest {
    pub(crate) logical_bucket_id: String,
    pub(crate) write_prefix: Option<String>,
}

#[derive(Debug, Clone, Copy)]
pub(crate) struct OffsetPage {
    pub(crate) limit: i64,
    pub(crate) offset: i64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageOverviewQuery {
    /// Number of monthly trend buckets. Clamped by the handler to 1..24.
    pub(crate) trend_months: Option<i64>,
}

/// Storage center dashboard aggregate.
///
/// Capacity, usage and binding figures are tenant-scoped; the catalog block is
/// platform-wide because `dr_drive_storage_provider_kind` has no tenant column.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageOverviewResponse {
    pub(crate) generated_at: String,
    pub(crate) scope_tenant_id: String,
    pub(crate) capacity: StorageOverviewCapacityResponse,
    pub(crate) providers: StorageOverviewProvidersResponse,
    pub(crate) bindings: StorageOverviewBindingsResponse,
    pub(crate) catalog: StorageOverviewCatalogResponse,
    pub(crate) trend: Vec<StorageOverviewTrendPointResponse>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageOverviewCapacityResponse {
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) total_object_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) active_object_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) deleted_object_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) used_bytes: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) average_object_bytes: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64::option")]
    pub(crate) largest_object_bytes: Option<i64>,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) bucket_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64::option")]
    pub(crate) quota_bytes: Option<i64>,
    pub(crate) quota_configured: bool,
    pub(crate) quota_usage_ratio: Option<f64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageOverviewProvidersResponse {
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) total_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) active_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) disabled_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) deleted_count: i64,
    pub(crate) usage: Vec<StorageOverviewProviderUsageResponse>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageOverviewProviderUsageResponse {
    pub(crate) provider_id: String,
    pub(crate) name: String,
    pub(crate) provider_kind: String,
    pub(crate) status: String,
    pub(crate) bucket: String,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) object_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) used_bytes: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) binding_count: i64,
    pub(crate) is_tenant_default: bool,
    pub(crate) capacity_share: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageOverviewBindingsResponse {
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) total_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) active_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) inactive_count: i64,
    pub(crate) by_scope: StorageOverviewBindingScopeCountsResponse,
    pub(crate) has_tenant_default: bool,
    pub(crate) tenant_default_binding_id: Option<String>,
    pub(crate) tenant_default_provider_id: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageOverviewBindingScopeCountsResponse {
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) tenant_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) space_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) space_type_count: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageOverviewCatalogResponse {
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) total_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) enabled_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) disabled_count: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageOverviewTrendPointResponse {
    pub(crate) period_label: String,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) object_count: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) bytes: i64,
}

// ---------------------------------------------------------------------------
// Cross-provider storage migration
// ---------------------------------------------------------------------------

/// Open a migration run.
///
/// `id` is caller-supplied, matching `CreateStorageProviderRequest`: the caller
/// owns idempotency, so a retried plan cannot create a second run for the same
/// intended migration.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct CreateStorageMigrationRequest {
    pub(crate) id: String,
    pub(crate) name: String,
    pub(crate) source_provider_id: String,
    pub(crate) target_provider_id: String,
    /// Optional target bucket; defaults to the target provider's own bucket.
    pub(crate) target_bucket: Option<String>,
    /// Re-point objects and bindings once every object has been copied.
    #[serde(default)]
    pub(crate) apply_binding_switch: bool,
}

/// Drive a run forward by one bounded batch.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct RunStorageMigrationRequest {
    /// Objects to copy in this call. Clamped into a supported range rather than
    /// rejected: this is a throughput knob, not a contract.
    pub(crate) batch_size: Option<i64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct StorageMigrationQuery {
    pub(crate) status: Option<String>,
    #[serde(rename = "page_size")]
    pub(crate) page_size: Option<i64>,
    #[serde(rename = "cursor")]
    pub(crate) page_token: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct StorageMigrationItemQuery {
    pub(crate) status: Option<String>,
    #[serde(rename = "page_size")]
    pub(crate) page_size: Option<i64>,
    #[serde(rename = "cursor")]
    pub(crate) page_token: Option<String>,
}

/// Cancel takes no body.
///
/// The operator is *not* accepted from the client: it is a request-context
/// field, resolved from the verified `WebRequestContext`. Accepting a client
/// value would let a caller file an audit row under someone else's name, which
/// is exactly what the schema gate forbids.
#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct CancelStorageMigrationRequest {}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageMigrationResponse {
    pub(crate) id: String,
    pub(crate) name: String,
    pub(crate) source_provider_id: String,
    pub(crate) target_provider_id: String,
    pub(crate) target_bucket: Option<String>,
    pub(crate) status: String,
    pub(crate) apply_binding_switch: bool,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) objects_total: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) objects_copied: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) objects_failed: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) objects_outstanding: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) bytes_copied: i64,
    pub(crate) progress_ratio: f64,
    pub(crate) failure_message: Option<String>,
    pub(crate) created_by: String,
    pub(crate) updated_by: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageMigrationItemResponse {
    pub(crate) id: String,
    pub(crate) storage_object_id: String,
    pub(crate) source_provider_id: String,
    pub(crate) source_bucket: String,
    pub(crate) source_object_key: String,
    pub(crate) target_provider_id: String,
    pub(crate) target_bucket: String,
    pub(crate) target_object_key: String,
    pub(crate) content_type: String,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) content_length: i64,
    pub(crate) checksum_sha256_hex: String,
    pub(crate) status: String,
    pub(crate) verified_checksum_sha256_hex: Option<String>,
    pub(crate) failure_message: Option<String>,
}

/// Report returned by a drive call, so the caller learns what this batch did
/// without a second round trip.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageMigrationRunResponse {
    pub(crate) migration: StorageMigrationResponse,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) copied_this_batch: i64,
    #[serde(with = "sdkwork_utils_rust::serde_int64")]
    pub(crate) failed_this_batch: i64,
    pub(crate) completed: bool,
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `API_SPEC.md` §13.6: every int64 wire field is a decimal string.
    ///
    /// The generated Go/Rust/Java SDKs type these fields as `string`, so a JSON
    /// number makes the whole response undecodable for them. These assertions
    /// are the cheap, database-free guard for the six response families that
    /// had drifted.
    #[test]
    fn int64_wire_fields_are_serialized_as_decimal_strings() {
        let provider = StorageProviderResponse {
            id: "provider-1".to_owned(),
            provider_kind: "s3_compatible".to_owned(),
            name: "S3".to_owned(),
            endpoint_url: "https://s3.us-east-1.amazonaws.com".to_owned(),
            region: Some("us-east-1".to_owned()),
            bucket: "tenant-assets".to_owned(),
            path_style: false,
            strict_tls: true,
            credential_ref: Some("plain:***".to_owned()),
            provider_account_id: None,
            server_side_encryption_mode: None,
            default_storage_class: None,
            status: "active".to_owned(),
            version: 7,
            credential_configured: true,
        };
        let provider_json = serde_json::to_value(&provider).expect("provider must serialize");
        assert_eq!(provider_json["version"], "7");

        let kind = StorageProviderKindResponse {
            provider_kind: "tencent_cos".to_owned(),
            display_name: "Tencent COS".to_owned(),
            enabled: true,
            sort_order: 3,
            version: 2,
            config_count: 5,
        };
        let kind_json = serde_json::to_value(&kind).expect("kind must serialize");
        assert_eq!(kind_json["sortOrder"], "3");
        assert_eq!(kind_json["version"], "2");
        assert_eq!(kind_json["configCount"], "5");

        let bucket = ProviderBucketListItemResponse {
            bucket: "tenant-assets".to_owned(),
            configured: true,
            exists: true,
            creation_date_epoch_ms: Some(1_780_531_200_000),
            region: Some("us-east-1".to_owned()),
        };
        let bucket_json = serde_json::to_value(&bucket).expect("bucket must serialize");
        assert_eq!(bucket_json["creationDateEpochMs"], "1780531200000");

        let object = ProviderObjectResponse {
            provider_id: "provider-1".to_owned(),
            bucket: "tenant-assets".to_owned(),
            object_kind: "object".to_owned(),
            object_key: "objects/file-a.bin".to_owned(),
            content_length: 128,
            content_type: Some("application/octet-stream".to_owned()),
            etag: None,
            version_id: None,
            storage_class: None,
            last_modified_epoch_ms: Some(1_780_531_200_000),
        };
        let object_json = serde_json::to_value(&object).expect("object must serialize");
        assert_eq!(object_json["contentLength"], "128");
        assert_eq!(object_json["lastModifiedEpochMs"], "1780531200000");

        let content = ProviderObjectContentResponse {
            provider_id: "provider-1".to_owned(),
            bucket: "tenant-assets".to_owned(),
            object_key: "objects/file-a.bin".to_owned(),
            content_type: None,
            size_bytes: 11,
            encoding: "utf8".to_owned(),
            content: "hello world".to_owned(),
            checksum_sha256: "abc".to_owned(),
        };
        let content_json = serde_json::to_value(&content).expect("content must serialize");
        assert_eq!(content_json["sizeBytes"], "11");

        let binding = StorageProviderBindingResponse {
            id: "binding-1".to_owned(),
            tenant_id: "100001".to_owned(),
            space_id: None,
            provider_id: "provider-1".to_owned(),
            binding_scope: "tenant".to_owned(),
            purpose: "primary".to_owned(),
            storage_root_prefix: "tenants/100001".to_owned(),
            lifecycle_status: "active".to_owned(),
            version: 4,
            storage_provider: provider,
        };
        let binding_json = serde_json::to_value(&binding).expect("binding must serialize");
        assert_eq!(binding_json["version"], "4");
        assert_eq!(binding_json["storageProvider"]["version"], "7");
    }
}
