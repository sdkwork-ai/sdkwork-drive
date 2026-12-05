//! Built-in storage provider bootstrap.
//!
//! The storage console starts on an empty plane: the provider-kind catalog is
//! initializable (`storageProviderKinds.create`) but nothing behind a kind
//! exists, so every "test connection" button has nothing to test and an
//! operator has to hand-write a provider configuration *and* an account-center
//! account before the first byte can be moved. This route is that missing half.
//!
//! One run, per built-in **cloud** kind:
//!
//! 1. ensure an account-center account for the kind's vendor, carrying a
//!    **placeholder access-key pair** in the vendor's own key shape;
//! 2. ensure a provider configuration bound to that account (`provider_account_id`),
//!    so the credential source is the reusable account center rather than a
//!    per-provider copy;
//!
//! and once for the tenant: ensure the `local_filesystem` provider and make it
//! the tenant's default binding, so a fresh environment can store objects
//! without any cloud credential at all.
//!
//! Two rules make this safe to run repeatedly and safe to run on a live
//! installation:
//!
//! * **Nothing existing is overwritten.** A run creates what is missing and
//!   leaves everything else untouched — in particular it never rewrites the
//!   credential of an account that already exists, because that account may
//!   hold the operator's real keys by then. `credentialSeeded=false` in the
//!   response says exactly that: "this account kept its own credential".
//! * **Placeholder accounts are not made the vendor default.** `is_default`
//!   resolution clears the previous default in the same scope, so publishing a
//!   placeholder as default would silently re-point every consumer of that
//!   vendor at a stub credential. Providers reference their account by id
//!   instead, which is a pinned lookup and needs no default.
//!
//! ## Why the account is written here rather than seeded
//!
//! Credential material is sealed with a fail-closed AES-256-GCM envelope keyed
//! by `SDKWORK_IAM_PROVIDER_CREDENTIAL_MASTER_SECRET`, which a SQL seed cannot
//! produce. Seeding the accounts therefore has to be a runtime write through
//! `sdkwork-iam-provider-account-service` — the same call the console's own
//! "new account" form makes.
//!
//! ## Seed first, bootstrap second
//!
//! The complete vendor catalog — one provider row per mainstream cloud vendor,
//! with path-style/TLS/SSE/storage-class defaults and an `env:` credential
//! reference — plus the tenant's Tencent Cloud COS default binding is installed
//! by `database/seeds/common/002_storage_provider_catalog.sql`. That is what
//! makes `/admin/storage/providers` complete immediately after `install` or
//! `upgrade`, without waiting for a process to call this hook.
//!
//! This bootstrap is the tenant-specific completion path: it covers a console
//! tenant the seed does not (via `SDKWORK_DRIVE_BOOTSTRAP_TENANT_ID`) and
//! upgrades a deployment whose providers predate the seed. It creates a
//! provider only when the row is missing — an existing (seeded or operator
//! edited) row keeps its endpoint, bucket and credential source, and does not
//! get a sealed placeholder account attached to it.

use crate::app_context::DriveRequestContext;
use crate::audit::{record_audit_event, record_storage_provider_audit};
use crate::config::AdminStorageConfig;
use crate::dto::{
    InitializeStorageProviderRequest, OffsetPage, StorageProviderAccountDefaultResponse,
    StorageProviderInitializeResponse, VendorCapabilityDefaultsResponse,
    VendorCredentialFieldResponse,
};
use crate::error::{map_provider_account_error, map_service_error, ProblemDetail};
use crate::object_store::build_bucket_store_for_provider;
use crate::provider_lookup::get_active_provider;
use crate::provider_mappers::parse_storage_provider_kind;
use crate::response::{
    success_item, success_list_page_simple, StorageItemHttpResponse, StorageListHttpResponse,
};
use crate::state::AdminStorageState;
use crate::tencent_appid::{
    align_provider_bucket_appid, map_bucket_operation_error, unresolved_bucket_appid_error,
};
use crate::validators::{
    default_storage_provider_binding_id, default_storage_root_prefix,
    storage_provider_binding_purpose, storage_provider_binding_scope, StorageProviderBindingTarget,
};
use axum::extract::{Extension, Path, State};
use axum::http::StatusCode;
use axum::Json;
use sdkwork_drive_contract::drive::domain_events::admin_audit;
use sdkwork_drive_storage_contract::CreateBucketRequest;
use sdkwork_drive_workspace_service::application::quota_enforcement::ensure_tenant_can_allocate_bytes;
use sdkwork_drive_workspace_service::application::storage_provider_kind_service::DriveStorageProviderKindService;
use sdkwork_drive_workspace_service::application::storage_provider_service::{
    CreateStorageProviderCommand, DriveStorageProviderService, GetStorageProviderCommand,
};
use sdkwork_drive_workspace_service::domain::storage_provider::{
    DriveStorageProvider, DriveStorageProviderKind,
};
use sdkwork_drive_workspace_service::infrastructure::sql::quota_store::SqlQuotaStore;
use sdkwork_drive_workspace_service::infrastructure::sql::storage_provider_kind_store::SqlStorageProviderKindStore;
use sdkwork_drive_workspace_service::infrastructure::sql::storage_provider_store::SqlStorageProviderStore;
use sdkwork_drive_workspace_service::DriveServiceError;
use sdkwork_iam_provider_account_service::{
    create_account, list_accounts, resolve_account_scope, upsert_active_credential,
    AccountVisibility, NewProviderAccount, NewProviderCredential, ScopeCaller,
    ACCOUNT_SCOPE_PLATFORM, ACCOUNT_SCOPE_TENANT, ACCOUNT_TYPE_LONG_TERM_KEY,
    CAPABILITY_OBJECT_STORAGE, CREDENTIAL_KIND_ACCESS_KEY_PAIR, DEFAULT_CREDENTIAL_NAME,
    DEFAULT_ORGANIZATION_ID, PLATFORM_TENANT_ID,
};

/// Provider id prefix every bootstrapped row shares, so an operator can tell a
/// built-in row from one they created by hand. Also what makes the run
/// idempotent: the id is derived from the tenant and the kind, never random.
const BUILTIN_PROVIDER_ID_PREFIX: &str = "builtin-storage-provider-";

const LOCAL_PROVIDER_KIND: &str = "local_filesystem";
const LOCAL_PROVIDER_NAME: &str = "Built-in Local Filesystem";
/// `local_filesystem` stores under a filesystem path, not a bucket URL, and the
/// DDL requires `file://` plus `strict_tls = FALSE`.
const LOCAL_PROVIDER_ENDPOINT: &str = "file:///var/lib/sdkwork-drive";
/// `dr_drive_storage_provider.bucket` is format-checked but not existence-checked,
/// so a placeholder only has to be a legal name; the operator renames it when
/// pointing the row at a real bucket.
const LOCAL_PROVIDER_BUCKET: &str = "sdkwork-drive";

/// The cloud provider a fresh tenant's default binding points at.
///
/// SDKWork's primary cloud is Tencent Cloud COS, so a freshly bootstrapped plane
/// stores real objects there rather than only on the local filesystem. The
/// binding falls back to `local_filesystem` when the kind is disabled or its row
/// was never created, so the default is never a dangling reference.
const DEFAULT_PROVIDER_KIND: &str = "tencent_cos";

/// One vendor's credential-field shape: the labels an operator sees next to the
/// two halves of the key pair, and the identifier shape each half has.
///
/// This exists so a built-in vendor does not arrive in the console wearing
/// generic "Access Key ID / Secret Access Key" labels. Tencent calls its pair
/// SecretId/SecretKey, Huawei calls it AK/SK, Backblaze calls the id an
/// "Application Key ID" — an operator pasting keys into the wrong field is a
/// real, avoidable failure, and the label is what prevents it.
///
/// It is deliberately *metadata only*: nothing here changes how a credential is
/// sealed or sent. The account centre stores an access-key pair regardless of
/// what the vendor calls it, and the field labels travel with the bootstrap
/// response so the console renders the vendor's own vocabulary without a second
/// hand-maintained table.
#[derive(Clone, Copy)]
struct VendorCredentialFields {
    /// Label for the public half (`SecretId`, `AK`, `Application Key ID`, …).
    access_key_label: &'static str,
    /// Label for the private half (`SecretKey`, `SK`, …).
    secret_key_label: &'static str,
    /// Vendor-namespaced environment variable an operator may prefer over a
    /// literal, e.g. `COS_SECRET_ID`. Mirrors the console's default.
    default_env_access_key: &'static str,
    default_env_secret_key: &'static str,
    /// Console deep link where the operator mints the key pair.
    console_url: &'static str,
}

/// A built-in cloud provider kind, with the account it is bound to.
///
/// The endpoint and region mirror the console's kind picker
/// (`providerKindConfig.ts`), but they are *not* the same thing: that table is
/// presentation (it auto-fills a form the operator then edits), while these are
/// the values written into a row. Keeping the whole bootstrap — kind, vendor,
/// endpoint, key shape — in one table here is what keeps it readable.
struct BuiltinCloudProvider {
    /// `dr_drive_storage_provider.provider_kind`, and the suffix of the row id.
    provider_kind: &'static str,
    provider_name: &'static str,
    endpoint_url: &'static str,
    region: &'static str,
    bucket: &'static str,
    /// `iam_provider_account.vendor_code`.
    vendor_code: &'static str,
    /// Stable account code: what makes a re-run recognise its own account
    /// instead of creating a second one.
    account_code: &'static str,
    account_display_name: &'static str,
    /// Placeholder key material, in the vendor's own identifier shape so an
    /// operator can see at a glance that it is a placeholder.
    access_key_id: &'static str,
    secret_access_key: &'static str,
    /// The vendor's own field labels, so the console shows the right vocabulary.
    credential_fields: VendorCredentialFields,
}

/// The built-in cloud providers bootstrapped on a fresh plane.
///
/// One row per catalogued cloud vendor, so the console's provider list is
/// populated the moment the plane initializes. Endpoints and regions mirror the
/// console's kind picker (`providerKindConfig.ts`); the account key shapes are
/// unmistakable placeholders carrying the vendor's own identifier prefix.
///
/// `vendor_code` feeds `iam_provider_account.vendor_code`; adding a vendor here
/// also means adding it to the account center's accepted vendor list if that
/// list is ever narrowed (today it accepts any `^[a-z][a-z0-9_]{1,31}$`).
const BUILTIN_CLOUD_PROVIDERS: [BuiltinCloudProvider; 24] = [
    BuiltinCloudProvider {
        provider_kind: "s3_compatible",
        provider_name: "Built-in Amazon S3",
        endpoint_url: "https://s3.us-east-1.amazonaws.com",
        region: "us-east-1",
        bucket: "sdkwork-drive-s3-compatible",
        vendor_code: "aws",
        account_code: "builtin-aws-storage",
        account_display_name: "Built-in AWS storage account",
        // AWS's own documentation sample pair: unmistakably a placeholder, and
        // shaped exactly like a real access key id / secret.
        access_key_id: "AKIAIOSFODNN7EXAMPLE",
        secret_access_key: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key ID",
            secret_key_label: "Secret Access Key",
            default_env_access_key: "AWS_ACCESS_KEY_ID",
            default_env_secret_key: "AWS_SECRET_ACCESS_KEY",
            console_url: "https://console.aws.amazon.com/iam/home#/security_credentials",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "aliyun_oss",
        provider_name: "Built-in Alibaba Cloud OSS",
        endpoint_url: "https://oss-cn-hangzhou.aliyuncs.com",
        region: "cn-hangzhou",
        bucket: "sdkwork-drive-aliyun-oss",
        vendor_code: "aliyun",
        account_code: "builtin-aliyun-storage",
        account_display_name: "Built-in Alibaba Cloud storage account",
        access_key_id: "LTAI5tPLACEHOLDER0000",
        secret_access_key: "PLACEHOLDER0000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "AccessKey ID",
            secret_key_label: "AccessKey Secret",
            default_env_access_key: "ALIBABA_CLOUD_ACCESS_KEY_ID",
            default_env_secret_key: "ALIBABA_CLOUD_ACCESS_KEY_SECRET",
            console_url: "https://ram.console.aliyun.com/manage/ak",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "tencent_cos",
        provider_name: "Built-in Tencent Cloud COS",
        endpoint_url: "https://cos.ap-guangzhou.myqcloud.com",
        region: "ap-guangzhou",
        // No APPID suffix on purpose: Tencent COS addresses a bucket as
        // `<name>-<APPID>`, and only the operator's own account knows its APPID.
        // Hard-coding the vendor documentation's example value here made every
        // fresh plane address another account's namespace and answer
        // `Access Denied.` even with a fully privileged key pair. Initialization
        // appends the APPID derived from the bound account's own inventory.
        bucket: "sdkwork-drive-cos",
        vendor_code: "tencent",
        account_code: "builtin-tencent-storage",
        account_display_name: "Built-in Tencent Cloud storage account",
        access_key_id: "AKIDPLACEHOLDER00000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "SecretId",
            secret_key_label: "SecretKey",
            default_env_access_key: "COS_SECRET_ID",
            default_env_secret_key: "COS_SECRET_KEY",
            console_url: "https://console.cloud.tencent.com/cam/capi",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "huawei_obs",
        provider_name: "Built-in Huawei Cloud OBS",
        endpoint_url: "https://obs.cn-north-1.myhuaweicloud.com",
        region: "cn-north-1",
        bucket: "sdkwork-drive-huawei-obs",
        vendor_code: "huawei",
        account_code: "builtin-huawei-storage",
        account_display_name: "Built-in Huawei Cloud storage account",
        access_key_id: "PLACEHOLDER00000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key ID (AK)",
            secret_key_label: "Secret Access Key (SK)",
            default_env_access_key: "HUAWEI_ACCESS_KEY_ID",
            default_env_secret_key: "HUAWEI_SECRET_ACCESS_KEY",
            console_url: "https://console.huaweicloud.com/iam/#/myCredential",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "volcengine_tos",
        provider_name: "Built-in Volcengine TOS",
        endpoint_url: "https://tos-cn-beijing.volces.com",
        region: "cn-beijing",
        bucket: "sdkwork-drive-volcengine-tos",
        vendor_code: "volcengine",
        account_code: "builtin-volcengine-storage",
        account_display_name: "Built-in Volcengine storage account",
        access_key_id: "AKPLACEHOLDER00000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key ID (AK)",
            secret_key_label: "Secret Access Key (SK)",
            default_env_access_key: "VOLC_ACCESSKEY",
            default_env_secret_key: "VOLC_SECRETKEY",
            console_url: "https://console.volcengine.com/iam/keymanage/",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "google_cloud_storage",
        provider_name: "Built-in Google Cloud Storage",
        endpoint_url: "https://storage.googleapis.com",
        region: "us-central1",
        bucket: "sdkwork-drive-gcs",
        vendor_code: "google",
        account_code: "builtin-google-storage",
        account_display_name: "Built-in Google Cloud storage account",
        access_key_id: "GOOGPLACEHOLDER0000000000000000000000000000000000000000000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "HMAC Access ID",
            secret_key_label: "HMAC Secret",
            default_env_access_key: "GOOGLE_ACCESS_KEY_ID",
            default_env_secret_key: "GOOGLE_SECRET_ACCESS_KEY",
            console_url: "https://console.cloud.google.com/storage/settings;tab=interoperability",
        },
    },
    // --- Mainland China ---------------------------------------------------
    BuiltinCloudProvider {
        provider_kind: "baidu_bos",
        provider_name: "Built-in Baidu Cloud BOS",
        endpoint_url: "https://s3.bj.bcebos.com",
        region: "bj",
        bucket: "sdkwork-drive-baidu-bos",
        vendor_code: "baidu",
        account_code: "builtin-baidu-storage",
        account_display_name: "Built-in Baidu Cloud storage account",
        access_key_id: "ALTAKPLACEHOLDER00000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key ID (AK)",
            secret_key_label: "Secret Access Key (SK)",
            default_env_access_key: "BCE_ACCESS_KEY_ID",
            default_env_secret_key: "BCE_SECRET_ACCESS_KEY",
            console_url: "https://console.bce.baidu.com/iam/#/iam/accesslist",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "kingsoft_ks3",
        provider_name: "Built-in Kingsoft Cloud KS3",
        endpoint_url: "https://ks3-cn-beijing.ksyuncs.com",
        region: "BEIJING",
        bucket: "sdkwork-drive-ks3",
        vendor_code: "kingsoft",
        account_code: "builtin-kingsoft-storage",
        account_display_name: "Built-in Kingsoft Cloud storage account",
        access_key_id: "AKLTPLACEHOLDER000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key ID",
            secret_key_label: "Secret Access Key",
            default_env_access_key: "KS3_ACCESS_KEY_ID",
            default_env_secret_key: "KS3_SECRET_ACCESS_KEY",
            console_url: "https://console.ksyun.com/#/accessKey/list",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "qiniu_kodo",
        provider_name: "Built-in Qiniu Kodo",
        endpoint_url: "https://s3-cn-east-1.qiniucs.com",
        region: "cn-east-1",
        bucket: "sdkwork-drive-qiniu-kodo",
        vendor_code: "qiniu",
        account_code: "builtin-qiniu-storage",
        account_display_name: "Built-in Qiniu storage account",
        access_key_id: "PLACEHOLDER0000000000000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "AccessKey",
            secret_key_label: "SecretKey",
            default_env_access_key: "QINIU_ACCESS_KEY",
            default_env_secret_key: "QINIU_SECRET_KEY",
            console_url: "https://portal.qiniu.com/user/key",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "china_mobile_ecloud",
        provider_name: "Built-in China Mobile Ecloud",
        endpoint_url: "https://eos-wuxi-1.cmecloud.cn",
        region: "wuxi-1",
        bucket: "sdkwork-drive-ecloud",
        vendor_code: "china_mobile",
        account_code: "builtin-china-mobile-storage",
        account_display_name: "Built-in China Mobile Ecloud storage account",
        access_key_id: "PLACEHOLDER0000000000000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key (AK)",
            secret_key_label: "Secret Key (SK)",
            default_env_access_key: "ECLOUD_ACCESS_KEY",
            default_env_secret_key: "ECLOUD_SECRET_KEY",
            console_url: "https://ecloud.10086.cn/",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "china_telecom_eos",
        provider_name: "Built-in China Telecom EOS",
        endpoint_url: "https://ooscn-shanghai.ctyunapi.cn",
        region: "shanghai",
        bucket: "sdkwork-drive-ctyun-eos",
        vendor_code: "china_telecom",
        account_code: "builtin-china-telecom-storage",
        account_display_name: "Built-in China Telecom EOS storage account",
        access_key_id: "PLACEHOLDER0000000000000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key (AK)",
            secret_key_label: "Secret Key (SK)",
            default_env_access_key: "CTYUN_ACCESS_KEY",
            default_env_secret_key: "CTYUN_SECRET_KEY",
            console_url: "https://www.ctyun.cn/console/user/aksk",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "china_unicom_wo",
        provider_name: "Built-in China Unicom Wo Cloud",
        endpoint_url: "https://oss-cn-hangzhou.wocloud.com",
        region: "hangzhou",
        bucket: "sdkwork-drive-unicom-wo",
        vendor_code: "china_unicom",
        account_code: "builtin-china-unicom-storage",
        account_display_name: "Built-in China Unicom Wo Cloud storage account",
        access_key_id: "PLACEHOLDER0000000000000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key (AK)",
            secret_key_label: "Secret Key (SK)",
            default_env_access_key: "WO_ACCESS_KEY",
            default_env_secret_key: "WO_SECRET_KEY",
            console_url: "https://www.wocloud.com.cn/",
        },
    },
    // --- Rest of world ----------------------------------------------------
    BuiltinCloudProvider {
        provider_kind: "minio",
        provider_name: "Built-in MinIO",
        endpoint_url: "https://minio.internal.sdkwork.local",
        region: "us-east-1",
        bucket: "sdkwork-drive-minio",
        vendor_code: "minio",
        account_code: "builtin-minio-storage",
        account_display_name: "Built-in MinIO storage account",
        access_key_id: "minioadmin-placeholder",
        secret_access_key: "minioadmin-placeholder-secret",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key",
            secret_key_label: "Secret Key",
            default_env_access_key: "MINIO_ROOT_USER",
            default_env_secret_key: "MINIO_ROOT_PASSWORD",
            console_url: "https://min.io/docs/minio/linux/administration/identity-access-management/minio-user-management.html",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "cloudflare_r2",
        provider_name: "Built-in Cloudflare R2",
        endpoint_url: "https://placeholder.r2.cloudflarestorage.com",
        region: "auto",
        bucket: "sdkwork-drive-r2",
        vendor_code: "cloudflare",
        account_code: "builtin-cloudflare-r2-storage",
        account_display_name: "Built-in Cloudflare R2 storage account",
        access_key_id: "PLACEHOLDER0000000000000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key ID",
            secret_key_label: "Secret Access Key",
            default_env_access_key: "R2_ACCESS_KEY_ID",
            default_env_secret_key: "R2_SECRET_ACCESS_KEY",
            console_url: "https://dash.cloudflare.com/?to=/:account/r2/api-tokens",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "backblaze_b2",
        provider_name: "Built-in Backblaze B2",
        endpoint_url: "https://s3.us-west-004.backblazeb2.com",
        region: "us-west-004",
        bucket: "sdkwork-drive-b2",
        vendor_code: "backblaze",
        account_code: "builtin-backblaze-storage",
        account_display_name: "Built-in Backblaze B2 storage account",
        access_key_id: "PLACEHOLDER0000000000000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Application Key ID",
            secret_key_label: "Application Key",
            default_env_access_key: "B2_APPLICATION_KEY_ID",
            default_env_secret_key: "B2_APPLICATION_KEY",
            console_url: "https://secure.backblaze.com/app_keys.htm",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "wasabi",
        provider_name: "Built-in Wasabi",
        endpoint_url: "https://s3.us-east-1.wasabisys.com",
        region: "us-east-1",
        bucket: "sdkwork-drive-wasabi",
        vendor_code: "wasabi",
        account_code: "builtin-wasabi-storage",
        account_display_name: "Built-in Wasabi storage account",
        access_key_id: "PLACEHOLDER0000000000000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key",
            secret_key_label: "Secret Key",
            default_env_access_key: "WASABI_ACCESS_KEY",
            default_env_secret_key: "WASABI_SECRET_KEY",
            console_url: "https://console.wasabisys.com/#/access_keys",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "digitalocean_spaces",
        provider_name: "Built-in DigitalOcean Spaces",
        endpoint_url: "https://nyc3.digitaloceanspaces.com",
        region: "nyc3",
        bucket: "sdkwork-drive-do-spaces",
        vendor_code: "digitalocean",
        account_code: "builtin-digitalocean-storage",
        account_display_name: "Built-in DigitalOcean Spaces storage account",
        access_key_id: "DO00PLACEHOLDER0000000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key",
            secret_key_label: "Secret Key",
            default_env_access_key: "SPACES_ACCESS_KEY_ID",
            default_env_secret_key: "SPACES_SECRET_ACCESS_KEY",
            console_url: "https://cloud.digitalocean.com/account/api/tokens",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "linode_object_storage",
        provider_name: "Built-in Akamai / Linode Object Storage",
        endpoint_url: "https://us-east-1.linodeobjects.com",
        region: "us-east-1",
        bucket: "sdkwork-drive-linode",
        vendor_code: "linode",
        account_code: "builtin-linode-storage",
        account_display_name: "Built-in Linode Object Storage account",
        access_key_id: "PLACEHOLDER0000000000000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key",
            secret_key_label: "Secret Key",
            default_env_access_key: "LINODE_ACCESS_KEY",
            default_env_secret_key: "LINODE_SECRET_KEY",
            console_url: "https://cloud.linode.com/object-storage/access-keys",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "vultr_object_storage",
        provider_name: "Built-in Vultr Object Storage",
        endpoint_url: "https://ewr1.vultrobjects.com",
        region: "ewr1",
        bucket: "sdkwork-drive-vultr",
        vendor_code: "vultr",
        account_code: "builtin-vultr-storage",
        account_display_name: "Built-in Vultr Object Storage account",
        access_key_id: "PLACEHOLDER0000000000000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key",
            secret_key_label: "Secret Key",
            default_env_access_key: "VULTR_ACCESS_KEY",
            default_env_secret_key: "VULTR_SECRET_KEY",
            console_url: "https://my.vultr.com/objectstorage/",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "scaleway_object_storage",
        provider_name: "Built-in Scaleway Object Storage",
        endpoint_url: "https://s3.fr-par.scw.cloud",
        region: "fr-par",
        bucket: "sdkwork-drive-scaleway",
        vendor_code: "scaleway",
        account_code: "builtin-scaleway-storage",
        account_display_name: "Built-in Scaleway Object Storage account",
        access_key_id: "SCWPLACEHOLDER00000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key",
            secret_key_label: "Secret Key",
            default_env_access_key: "SCW_ACCESS_KEY",
            default_env_secret_key: "SCW_SECRET_KEY",
            console_url: "https://console.scaleway.com/iam/api-keys",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "oracle_cloud_storage",
        provider_name: "Built-in Oracle Cloud Object Storage",
        endpoint_url: "https://placeholder.oraclecloud.com",
        region: "us-ashburn-1",
        bucket: "sdkwork-drive-oci",
        vendor_code: "oracle",
        account_code: "builtin-oracle-storage",
        account_display_name: "Built-in Oracle Cloud storage account",
        access_key_id: "PLACEHOLDER0000000000000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key",
            secret_key_label: "Secret Key",
            default_env_access_key: "OCI_ACCESS_KEY",
            default_env_secret_key: "OCI_SECRET_KEY",
            console_url: "https://cloud.oracle.com/identity/domains/my-profile/api-keys",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "ibm_cos",
        provider_name: "Built-in IBM Cloud Object Storage",
        endpoint_url: "https://s3.us-east.cloud-object-storage.appdomain.cloud",
        region: "us-east",
        bucket: "sdkwork-drive-ibm-cos",
        vendor_code: "ibm",
        account_code: "builtin-ibm-storage",
        account_display_name: "Built-in IBM Cloud Object Storage account",
        access_key_id: "PLACEHOLDER0000000000000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "Access Key ID",
            secret_key_label: "Secret Access Key",
            default_env_access_key: "IBM_COS_ACCESS_KEY_ID",
            default_env_secret_key: "IBM_COS_SECRET_ACCESS_KEY",
            console_url: "https://cloud.ibm.com/iam/apikeys",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "alibaba_cloud_international",
        provider_name: "Built-in Alibaba Cloud OSS (International)",
        endpoint_url: "https://oss-ap-southeast-1.aliyuncs.com",
        region: "ap-southeast-1",
        bucket: "sdkwork-drive-aliyun-intl",
        vendor_code: "aliyun",
        account_code: "builtin-aliyun-intl-storage",
        account_display_name: "Built-in Alibaba Cloud international storage account",
        access_key_id: "LTAI5tPLACEHOLDER0000",
        secret_access_key: "PLACEHOLDER0000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "AccessKey ID",
            secret_key_label: "AccessKey Secret",
            default_env_access_key: "ALIBABA_CLOUD_ACCESS_KEY_ID",
            default_env_secret_key: "ALIBABA_CLOUD_ACCESS_KEY_SECRET",
            console_url: "https://account.alibabacloud.com/",
        },
    },
    BuiltinCloudProvider {
        provider_kind: "tencent_cloud_international",
        provider_name: "Built-in Tencent Cloud COS (International)",
        endpoint_url: "https://cos.ap-singapore.myqcloud.com",
        region: "ap-singapore",
        bucket: "sdkwork-drive-cos-intl",
        vendor_code: "tencent",
        account_code: "builtin-tencent-intl-storage",
        account_display_name: "Built-in Tencent Cloud international storage account",
        access_key_id: "AKIDPLACEHOLDER00000000",
        secret_access_key: "PLACEHOLDER0000000000000000000000",
        credential_fields: VendorCredentialFields {
            access_key_label: "SecretId",
            secret_key_label: "SecretKey",
            default_env_access_key: "COS_SECRET_ID",
            default_env_secret_key: "COS_SECRET_KEY",
            console_url: "https://console.intl.cloud.tencent.com/cam/capi",
        },
    },
];

/// Offset page covering every built-in kind in one response: one row per
/// catalogued kind, so the endpoint is not paginated — it answers "what does the
/// plane look like now", not "give me a slice of a large set".
const ALL_BUILTIN_KINDS_PAGE: OffsetPage = OffsetPage {
    limit: 100,
    offset: 0,
};

fn provider_id_for(tenant_id: &str, provider_kind: &str) -> String {
    // Provider ids are global while `dr_drive_storage_provider.tenant_id` is
    // not, so the tenant is part of the id: a plain kind-derived id would make
    // the second tenant's bootstrap collide with the first tenant's row and be
    // rejected as a cross-tenant conflict, leaving that console empty. The
    // tenant prefix also keeps a deployment that once seeded the platform
    // sentinel tenant from blocking the real console tenant.
    let canonical = format!(
        "{BUILTIN_PROVIDER_ID_PREFIX}{tenant_id}-{}",
        provider_kind.replace('_', "-")
    );
    if canonical.len() <= 64 {
        return canonical;
    }

    // `dr_drive_storage_provider.id` is VARCHAR(64). The two international
    // vendor kinds already reach 67 characters with a realistic tenant id, so
    // the canonical id cannot be inserted at all and the whole one-click
    // bootstrap transaction rolls back with `value too long`. Keep a readable
    // prefix and append a stable FNV-1a hash: deterministic across re-runs,
    // unique across tenants and kinds.
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in canonical.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    let suffix = format!("{hash:016x}");
    let keep = 64 - suffix.len() - 1;
    let mut shortened: String = canonical.chars().take(keep).collect();
    shortened.push('-');
    shortened.push_str(&suffix);
    shortened
}

/// The per-tenant id of the credential-free fallback provider.
fn local_provider_id_for(tenant_id: &str) -> String {
    provider_id_for(tenant_id, LOCAL_PROVIDER_KIND)
}

/// The per-tenant id of the default cloud provider.
fn default_provider_id_for(tenant_id: &str) -> String {
    provider_id_for(tenant_id, DEFAULT_PROVIDER_KIND)
}

/// The vendor's own key-pair labels, carried into the bootstrap response so the
/// console renders `SecretId`/`SecretKey` instead of generic AWS wording.
///
/// Extracted because both branches of the account-defaults handler report it —
/// the "row already exists" branch and the "row created now" branch — and an
/// operator must not see a different vocabulary depending on whether the seed
/// or the bootstrap produced the row.
fn vendor_credential_fields_for(builtin: &BuiltinCloudProvider) -> VendorCredentialFieldResponse {
    VendorCredentialFieldResponse {
        access_key_label: builtin.credential_fields.access_key_label.to_owned(),
        secret_key_label: builtin.credential_fields.secret_key_label.to_owned(),
        default_env_access_key: builtin.credential_fields.default_env_access_key.to_owned(),
        default_env_secret_key: builtin.credential_fields.default_env_secret_key.to_owned(),
        console_url: builtin.credential_fields.console_url.to_owned(),
    }
}

/// The advanced-control defaults a bootstrap run reports for one vendor.
///
/// Extracted as a free function so the handler and the test that guards its
/// payload call *the same* code: a test that rebuilt this body inline would
/// keep passing after the handler stopped calling it.
///
/// Reads the contract's single vendor table, so the server's capability report
/// and the console's editor dropdowns cannot disagree about what a vendor
/// accepts.
fn vendor_capability_defaults_for(
    kind: &DriveStorageProviderKind,
) -> VendorCapabilityDefaultsResponse {
    VendorCapabilityDefaultsResponse {
        server_side_encryption_modes: kind
            .supported_sse_modes()
            .iter()
            .map(|mode| (*mode).to_owned())
            .collect(),
        storage_classes: kind
            .supported_storage_classes()
            .iter()
            .map(|class| (*class).to_owned())
            .collect(),
    }
}

fn provider_service(
    state: &AdminStorageState,
) -> DriveStorageProviderService<SqlStorageProviderStore> {
    DriveStorageProviderService::new(SqlStorageProviderStore::new(state.pool.clone()))
}

/// Whether a provider row already exists, without treating "absent" as an error.
async fn provider_exists(
    state: &AdminStorageState,
    provider_id: &str,
) -> Result<bool, (StatusCode, Json<ProblemDetail>)> {
    Ok(load_provider(state, provider_id).await?.is_some())
}

/// Load one provider row, treating "absent" as `None` rather than an error.
async fn load_provider(
    state: &AdminStorageState,
    provider_id: &str,
) -> Result<Option<DriveStorageProvider>, (StatusCode, Json<ProblemDetail>)> {
    match provider_service(state)
        .get_storage_provider(GetStorageProviderCommand {
            provider_id: provider_id.to_owned(),
        })
        .await
    {
        Ok(provider) => Ok(Some(provider)),
        Err(DriveServiceError::NotFound(_)) => Ok(None),
        Err(error) => Err(map_service_error(error)),
    }
}

/// Find this run's account for one vendor, if it is already there.
///
/// The listing is pinned to the writing scope rather than searched across it: a
/// placeholder account some other tenant owns is not this run's to reuse, and
/// matching on the account code alone would bind this tenant's provider to a
/// foreign account.
async fn find_existing_account_id(
    state: &AdminStorageState,
    operator_id: &str,
    account_tenant_id: &str,
    scope_type: &str,
    account_code: &str,
) -> Result<Option<String>, (StatusCode, Json<ProblemDetail>)> {
    let visibility = AccountVisibility {
        tenant_id: account_tenant_id.to_owned(),
        user_id: Some(operator_id.to_owned()),
        organization_id: None,
        // A platform-scope account lives in the platform tenant and is only
        // reachable through this flag; a tenant-scope one is reached directly.
        include_platform: scope_type == ACCOUNT_SCOPE_PLATFORM,
        include_tenant_shared: true,
        include_organization_shared: false,
        scope_type: Some(scope_type.to_owned()),
        owner_user_id: None,
    };
    let (accounts, _total) = list_accounts(
        &state.pool,
        &visibility,
        None,
        None,
        None,
        Some(account_code),
        50,
        0,
    )
    .await
    .map_err(map_provider_account_error)?;
    Ok(accounts
        .into_iter()
        .find(|account| account.account_code == account_code)
        .map(|account| account.id))
}

/// Ensure the account-center account for one cloud provider kind.
///
/// Returns `(account_id, account_created, credential_seeded)`.
///
/// The account always carries the catalog's unmistakable placeholder pair. No
/// caller may hand in real material: a key pair reaches a provider account only
/// through the console binding flow, which seals it in the account center.
async fn ensure_vendor_account(
    state: &AdminStorageState,
    tenant_id: &str,
    operator_id: &str,
    builtin: &BuiltinCloudProvider,
) -> Result<(String, bool, bool), (StatusCode, Json<ProblemDetail>)> {
    // A platform-scope account is resolvable from every tenant, which is what
    // makes one placeholder account reusable across the whole installation; it
    // may only be minted from inside the platform tenant, so a tenant console
    // gets the tenant-scope form instead of a refusal.
    let scope_type = if tenant_id.trim() == PLATFORM_TENANT_ID {
        ACCOUNT_SCOPE_PLATFORM
    } else {
        ACCOUNT_SCOPE_TENANT
    };
    // `create_account` moves a platform-scope row into the platform tenant, so
    // the lookup has to look there too or a re-run would create a duplicate.
    let account_tenant_id = if scope_type == ACCOUNT_SCOPE_PLATFORM {
        PLATFORM_TENANT_ID
    } else {
        tenant_id
    };

    if let Some(existing) = find_existing_account_id(
        state,
        operator_id,
        account_tenant_id,
        scope_type,
        builtin.account_code,
    )
    .await?
    {
        // Existing account: keep it, and in particular keep its credential. By
        // the time a bootstrap is re-run the operator may already have replaced
        // the placeholder with real keys, and rewriting them would break the very
        // provider this run is meant to help.
        return Ok((existing, false, false));
    }

    let caller = ScopeCaller::new(tenant_id, Some(operator_id), Some(DEFAULT_ORGANIZATION_ID))
        .managing_shared(true);
    let resolved = resolve_account_scope(
        Some(scope_type),
        None,
        &caller,
        Some(DEFAULT_ORGANIZATION_ID),
    )
    .map_err(map_provider_account_error)?;

    let account = create_account(
        &state.pool,
        &NewProviderAccount {
            tenant_id: tenant_id.to_owned(),
            organization_id: resolved.organization_id,
            scope_type: resolved.scope_type,
            owner_user_id: resolved.owner_user_id,
            // See the module docs: publishing a placeholder as the vendor
            // default would re-point every consumer of that vendor at a stub.
            is_default: false,
            vendor_code: builtin.vendor_code.to_owned(),
            account_code: builtin.account_code.to_owned(),
            display_name: builtin.account_display_name.to_owned(),
            account_type: ACCOUNT_TYPE_LONG_TERM_KEY.to_owned(),
            environment: "production".to_owned(),
            external_account_id: None,
            capability_codes: vec![CAPABILITY_OBJECT_STORAGE.to_owned()],
            region_code: Some(builtin.region.to_owned()),
            actor_id: operator_id.to_owned(),
        },
        &caller,
    )
    .await
    .map_err(map_provider_account_error)?;

    // The unmistakable placeholder pair. A fresh plane is never "commercial
    // ready from its environment alone": the operator binds the real key pair in
    // the storage console, where it is sealed in the account center and can be
    // rotated afterwards.
    let (access_key_id, secret_access_key) = (builtin.access_key_id, builtin.secret_access_key);

    upsert_active_credential(
        &state.pool,
        &NewProviderCredential {
            provider_account_id: account.id.clone(),
            credential_kind: CREDENTIAL_KIND_ACCESS_KEY_PAIR.to_owned(),
            credential_name: DEFAULT_CREDENTIAL_NAME.to_owned(),
            access_key_id: Some(access_key_id.to_owned()),
            secret_access_key: Some(secret_access_key.to_owned()),
            session_token: None,
            secret_text: None,
            expires_at: None,
            actor_id: operator_id.to_owned(),
        },
    )
    .await
    .map_err(map_provider_account_error)?;

    Ok((account.id, true, true))
}

/// Ensure one provider configuration exists, creating it when absent.
#[allow(clippy::too_many_arguments)]
async fn ensure_provider(
    state: &AdminStorageState,
    tenant_id: &str,
    operator_id: &str,
    provider_id: &str,
    provider_kind: &str,
    name: &str,
    endpoint_url: &str,
    region: Option<&str>,
    bucket: &str,
    provider_account_id: Option<&str>,
) -> Result<bool, (StatusCode, Json<ProblemDetail>)> {
    // Built-in provider ids are global, while the bootstrap can target any
    // tenant. Reusing an existing id across tenants would create a binding that
    // points at another tenant's row, so refuse loudly instead.
    match provider_service(state)
        .get_storage_provider(GetStorageProviderCommand {
            provider_id: provider_id.to_owned(),
        })
        .await
    {
        Ok(existing) => {
            if existing.tenant_id != tenant_id {
                return Err(map_service_error(DriveServiceError::Conflict(format!(
                    "built-in storage provider {provider_id} already belongs to tenant {}; \
                     set SDKWORK_DRIVE_BOOTSTRAP_TENANT_ID to that tenant or initialize this \
                     tenant from the storage console",
                    existing.tenant_id
                ))));
            }
            return Ok(false);
        }
        Err(DriveServiceError::NotFound(_)) => {}
        Err(error) => return Err(map_service_error(error)),
    }
    let kind = parse_storage_provider_kind(provider_kind).map_err(map_service_error)?;
    // A bootstrapped provider must be *usable as it stands*, not merely present:
    // the operator should only have to replace the credential, never discover
    // that the encryption mode or the storage class was left unset. Both come
    // from the same contract vendor table the console's dropdowns read, and the
    // first entry of each is that vendor's own default. A vendor that genuinely
    // has no choice gets `None`, which the service keeps as an unset field.
    let server_side_encryption_mode = kind
        .supported_sse_modes()
        .first()
        .map(|mode| (*mode).to_owned());
    let default_storage_class = kind
        .supported_storage_classes()
        .first()
        .map(|class| (*class).to_owned());
    provider_service(state)
        .create_storage_provider(CreateStorageProviderCommand {
            id: provider_id.to_owned(),
            tenant_id: tenant_id.to_owned(),
            provider_kind: kind,
            name: name.to_owned(),
            endpoint_url: endpoint_url.to_owned(),
            region: region.map(str::to_owned),
            bucket: bucket.to_owned(),
            // `None` lets the workspace service apply its per-kind defaults,
            // which is the same rule the console form uses.
            path_style: None,
            strict_tls: None,
            credential_ref: None,
            provider_account_id: provider_account_id.map(str::to_owned),
            server_side_encryption_mode,
            default_storage_class,
            status: Some("active".to_owned()),
            operator_id: operator_id.to_owned(),
        })
        .await
        .map_err(map_service_error)?;
    Ok(true)
}

/// Ensure the tenant default binding exists, without disturbing an existing one.
///
/// Returns whether this run wrote the binding.
pub(crate) async fn ensure_default_binding(
    state: &AdminStorageState,
    tenant_id: &str,
    operator_id: &str,
    provider_id: &str,
) -> Result<bool, (StatusCode, Json<ProblemDetail>)> {
    let target = StorageProviderBindingTarget::Tenant;
    let binding_id = default_storage_provider_binding_id(tenant_id, &target);
    let purpose = storage_provider_binding_purpose(&target);
    let existing = sqlx::query_scalar::<_, i64>(
        "SELECT COUNT(*) FROM dr_drive_storage_provider_binding
         WHERE tenant_id = $1 AND id = $2 AND purpose = $3 AND lifecycle_status != 'deleted'",
    )
    .bind(tenant_id)
    .bind(&binding_id)
    .bind(&purpose)
    .fetch_one(&state.pool)
    .await
    .map_err(|error| {
        map_service_error(DriveServiceError::Internal(format!(
            "read dr_drive_storage_provider_binding failed: {error}"
        )))
    })?;
    if existing > 0 {
        // An operator-chosen default is a decision, not a gap: leave it.
        return Ok(false);
    }

    // The guard above counts only rows that are not soft-deleted, so a default
    // the operator cleared through `DELETE /bindings/default` reaches this
    // insert as a "gap to fill". `ON CONFLICT DO NOTHING` would silently skip
    // that row (the id is deterministic), letting the run answer 200 with no
    // usable default written — re-create it instead, with the same upsert
    // semantics `PUT /bindings/default` uses, so re-running the bootstrap
    // actually leaves the plane usable.
    sqlx::query(
        "INSERT INTO dr_drive_storage_provider_binding (
            id, tenant_id, space_id, provider_id, binding_scope, purpose,
            storage_root_prefix, lifecycle_status, version, created_by, updated_by
         ) VALUES ($1, $2, NULL, $3, $4, $5, $6, 'active', 1, $7, $7)
         ON CONFLICT(id) DO UPDATE SET
            provider_id=excluded.provider_id,
            binding_scope=excluded.binding_scope,
            purpose=excluded.purpose,
            storage_root_prefix=excluded.storage_root_prefix,
            lifecycle_status='active',
            version=dr_drive_storage_provider_binding.version + 1,
            updated_by=excluded.updated_by,
            updated_at=CURRENT_TIMESTAMP",
    )
    .bind(&binding_id)
    .bind(tenant_id)
    .bind(provider_id)
    .bind(storage_provider_binding_scope(&target))
    .bind(&purpose)
    // Reuse the same derivation the binding routes use. Duplicating the literal
    // here would let this default and the operator-facing one drift apart the
    // day the object layout changes.
    .bind(default_storage_root_prefix(tenant_id, &target))
    .bind(operator_id)
    .execute(&state.pool)
    .await
    .map_err(|error| {
        map_service_error(DriveServiceError::Internal(format!(
            "insert dr_drive_storage_provider_binding failed: {error}"
        )))
    })?;
    Ok(true)
}

/// Ensure the three-layer default logical plane exists for a tenant.
///
/// The physical plane is the provider/bucket/account pair; this adds the
/// business-facing layer on top:
///
/// ```text
/// space type -> logical bucket -> provider configuration
/// ```
///
/// Every business scope is bound, so a fresh tenant is usable as soon as the
/// provider account credentials are edited. The inserts are `ON CONFLICT DO
/// NOTHING` on deterministic ids: a re-run never rewrites an operator's choice
/// of logical bucket, prefix, or provider.
pub(crate) async fn ensure_default_logical_plane(
    state: &AdminStorageState,
    tenant_id: &str,
    operator_id: &str,
    provider_id: &str,
) -> Result<bool, (StatusCode, Json<ProblemDetail>)> {
    let provider_root_prefix =
        default_storage_root_prefix(tenant_id, &StorageProviderBindingTarget::Tenant);
    let before = count_logical_plane_rows(state, tenant_id).await?;

    for (bucket_key, display_name, object_prefix) in [
        ("business", "Business Content", "logical/business"),
        ("system", "System Content", "logical/system"),
        ("archive", "Archive", "logical/archive"),
        ("temp", "Temporary", "logical/temp"),
    ] {
        let bucket_id = format!("logical-bucket:{tenant_id}:{bucket_key}");
        sqlx::query(
            "INSERT INTO dr_drive_logical_bucket (
                id, tenant_id, bucket_key, display_name, object_prefix,
                lifecycle_status, version, created_by, updated_by
             ) VALUES ($1, $2, $3, $4, $5, 'active', 1, $6, $6)
             ON CONFLICT (id) DO UPDATE SET
                lifecycle_status = 'active',
                version = dr_drive_logical_bucket.version + 1,
                updated_by = excluded.updated_by,
                updated_at = CURRENT_TIMESTAMP
             WHERE dr_drive_logical_bucket.lifecycle_status <> 'active'",
        )
        .bind(&bucket_id)
        .bind(tenant_id)
        .bind(bucket_key)
        .bind(display_name)
        .bind(object_prefix)
        .bind(operator_id)
        .execute(&state.pool)
        .await
        .map_err(|error| {
            map_service_error(DriveServiceError::Internal(format!(
                "insert dr_drive_logical_bucket failed: {error}"
            )))
        })?;

        let provider_binding_id = format!("logical-bucket-provider:{tenant_id}:{bucket_key}");
        sqlx::query(
            "INSERT INTO dr_drive_logical_bucket_provider_binding (
                id, tenant_id, logical_bucket_id, provider_id, storage_root_prefix,
                lifecycle_status, version, created_by, updated_by
             ) VALUES ($1, $2, $3, $4, $5, 'active', 1, $6, $6)
             ON CONFLICT (id) DO UPDATE SET
                provider_id = excluded.provider_id,
                storage_root_prefix = excluded.storage_root_prefix,
                lifecycle_status = 'active',
                version = dr_drive_logical_bucket_provider_binding.version + 1,
                updated_by = excluded.updated_by,
                updated_at = CURRENT_TIMESTAMP
             WHERE dr_drive_logical_bucket_provider_binding.lifecycle_status <> 'active'",
        )
        .bind(&provider_binding_id)
        .bind(tenant_id)
        .bind(&bucket_id)
        .bind(provider_id)
        .bind(&provider_root_prefix)
        .bind(operator_id)
        .execute(&state.pool)
        .await
        .map_err(|error| {
            map_service_error(DriveServiceError::Internal(format!(
                "insert dr_drive_logical_bucket_provider_binding failed: {error}"
            )))
        })?;
    }

    for (scope_id, bucket_key) in BUSINESS_SPACE_TYPE_SCOPES {
        let binding_id = format!("business-storage:{tenant_id}:space_type:{scope_id}");
        let bucket_id = format!("logical-bucket:{tenant_id}:{bucket_key}");
        sqlx::query(
            "INSERT INTO dr_drive_business_storage_binding (
                id, tenant_id, scope_type, scope_id, logical_bucket_id, write_prefix,
                lifecycle_status, version, created_by, updated_by
             ) VALUES ($1, $2, 'space_type', $3, $4, $5, 'active', 1, $6, $6)
             ON CONFLICT (id) DO UPDATE SET
                lifecycle_status = 'active',
                version = dr_drive_business_storage_binding.version + 1,
                updated_by = excluded.updated_by,
                updated_at = CURRENT_TIMESTAMP
             WHERE dr_drive_business_storage_binding.lifecycle_status <> 'active'",
        )
        .bind(&binding_id)
        .bind(tenant_id)
        .bind(scope_id)
        .bind(&bucket_id)
        .bind(format!("space-types/{scope_id}"))
        .bind(operator_id)
        .execute(&state.pool)
        .await
        .map_err(|error| {
            map_service_error(DriveServiceError::Internal(format!(
                "insert dr_drive_business_storage_binding failed: {error}"
            )))
        })?;
    }

    let tenant_binding_id = format!("business-storage:{tenant_id}:tenant:{tenant_id}");
    let tenant_bucket_id = format!("logical-bucket:{tenant_id}:business");
    sqlx::query(
        "INSERT INTO dr_drive_business_storage_binding (
            id, tenant_id, scope_type, scope_id, logical_bucket_id, write_prefix,
            lifecycle_status, version, created_by, updated_by
         ) VALUES ($1, $2, 'tenant', $2, $3, 'tenant', 'active', 1, $4, $4)
         ON CONFLICT (id) DO UPDATE SET
            lifecycle_status = 'active',
            version = dr_drive_business_storage_binding.version + 1,
            updated_by = excluded.updated_by,
            updated_at = CURRENT_TIMESTAMP
         WHERE dr_drive_business_storage_binding.lifecycle_status <> 'active'",
    )
    .bind(&tenant_binding_id)
    .bind(tenant_id)
    .bind(&tenant_bucket_id)
    .bind(operator_id)
    .execute(&state.pool)
    .await
    .map_err(|error| {
        map_service_error(DriveServiceError::Internal(format!(
            "insert tenant dr_drive_business_storage_binding failed: {error}"
        )))
    })?;

    let after = count_logical_plane_rows(state, tenant_id).await?;
    Ok(after > before)
}

async fn count_logical_plane_rows(
    state: &AdminStorageState,
    tenant_id: &str,
) -> Result<i64, (StatusCode, Json<ProblemDetail>)> {
    sqlx::query_scalar(
        "SELECT
           (SELECT COUNT(*) FROM dr_drive_logical_bucket WHERE tenant_id = $1)
         + (SELECT COUNT(*) FROM dr_drive_business_storage_binding WHERE tenant_id = $1)",
    )
    .bind(tenant_id)
    .fetch_one(&state.pool)
    .await
    .map_err(|error| {
        map_service_error(DriveServiceError::Internal(format!(
            "count logical storage plane rows failed: {error}"
        )))
    })
}

/// Re-point the tenant's logical plane and legacy fallback at one provider.
///
/// Only called after the readiness probe passes, so a broken provider can never
/// become the routing target. Existing objects keep their own provider/bucket
/// locators; this changes where *new* writes go.
pub(crate) async fn adopt_provider_for_tenant(
    state: &AdminStorageState,
    tenant_id: &str,
    operator_id: &str,
    provider_id: &str,
) -> Result<bool, (StatusCode, Json<ProblemDetail>)> {
    let root_prefix = default_storage_root_prefix(tenant_id, &StorageProviderBindingTarget::Tenant);
    let mut transaction = state.pool.begin().await.map_err(|error| {
        map_service_error(DriveServiceError::Internal(format!(
            "begin provider adoption transaction failed: {error}"
        )))
    })?;
    let logical = sqlx::query(
        "INSERT INTO dr_drive_logical_bucket_provider_binding (
            id, tenant_id, logical_bucket_id, provider_id, storage_root_prefix,
            lifecycle_status, version, created_by, updated_by
         )
         SELECT 'logical-bucket-provider:' || $1 || ':' || bucket_key,
                $1, id, $2, $3, 'active', 1, $4, $4
         FROM dr_drive_logical_bucket
         WHERE tenant_id = $1 AND lifecycle_status = 'active'
         ON CONFLICT(id) DO UPDATE SET
            provider_id = excluded.provider_id,
            storage_root_prefix = excluded.storage_root_prefix,
            lifecycle_status = 'active',
            version = dr_drive_logical_bucket_provider_binding.version + 1,
            updated_by = excluded.updated_by,
            updated_at = CURRENT_TIMESTAMP",
    )
    .bind(tenant_id)
    .bind(provider_id)
    .bind(&root_prefix)
    .bind(operator_id)
    .execute(&mut *transaction)
    .await
    .map_err(|error| {
        map_service_error(DriveServiceError::Internal(format!(
            "adopt logical provider binding failed: {error}"
        )))
    })?;

    let target = StorageProviderBindingTarget::Tenant;
    let binding_id = default_storage_provider_binding_id(tenant_id, &target);
    let fallback = sqlx::query(
        "INSERT INTO dr_drive_storage_provider_binding (
            id, tenant_id, space_id, provider_id, binding_scope, purpose,
            storage_root_prefix, lifecycle_status, version, created_by, updated_by
         ) VALUES ($1, $2, NULL, $3, 'tenant', 'primary', $4, 'active', 1, $5, $5)
         ON CONFLICT(id) DO UPDATE SET
            provider_id = excluded.provider_id,
            storage_root_prefix = excluded.storage_root_prefix,
            lifecycle_status = 'active',
            version = dr_drive_storage_provider_binding.version + 1,
            updated_by = excluded.updated_by,
            updated_at = CURRENT_TIMESTAMP",
    )
    .bind(&binding_id)
    .bind(tenant_id)
    .bind(provider_id)
    .bind(&root_prefix)
    .bind(operator_id)
    .execute(&mut *transaction)
    .await
    .map_err(|error| {
        map_service_error(DriveServiceError::Internal(format!(
            "adopt legacy tenant binding failed: {error}"
        )))
    })?;
    let changed = logical.rows_affected() > 0 || fallback.rows_affected() > 0;
    transaction.commit().await.map_err(|error| {
        map_service_error(DriveServiceError::Internal(format!(
            "commit provider adoption failed: {error}"
        )))
    })?;

    Ok(changed)
}

/// One-click initialization for a single provider configuration.
///
/// This is the completion action after the operator stores real cloud account
/// credentials. It makes the configured bucket exist on the vendor, establishes
/// the tenant default binding when the tenant has none, and materializes the
/// logical bucket/business binding plane. Re-running is safe: every step is
/// idempotent and never rewrites an operator choice.
pub(crate) async fn initialize_storage_provider(
    State(state): State<AdminStorageState>,
    Extension(ctx): Extension<DriveRequestContext>,
    Path(provider_id): Path<String>,
    payload: Option<Json<InitializeStorageProviderRequest>>,
) -> Result<
    StorageItemHttpResponse<StorageProviderInitializeResponse>,
    (StatusCode, Json<ProblemDetail>),
> {
    let tenant_id = ctx.resolve_tenant_id()?;
    let operator_id = ctx.resolve_operator_id()?;
    let adopt_as_default = payload
        .and_then(|Json(payload)| payload.adopt_as_default)
        .unwrap_or(false);
    let provider_id = crate::validators::require_non_empty_text(provider_id, "providerId")?;
    let mut provider = get_active_provider(&state, &tenant_id, &provider_id).await?;

    // A Tencent COS bucket is addressed as `<name>-<APPID>`; the seeded default
    // carries the vendor documentation's *example* APPID, which no real account
    // owns, so the vendor answers `Access Denied.` even for a capable key pair.
    // Repair the suffix from the bound account's own bucket inventory before the
    // store is asked to create anything.
    let appid_alignment = align_provider_bucket_appid(&state, &mut provider, &operator_id).await?;
    if let Some(problem) = unresolved_bucket_appid_error(&provider, &appid_alignment) {
        return Err(problem);
    }

    let object_store = build_bucket_store_for_provider(&state, &provider).await?;
    let created = object_store
        .create_bucket(CreateBucketRequest {
            bucket: provider.bucket.clone(),
        })
        .await
        .map_err(|error| map_bucket_operation_error(&provider, &appid_alignment, error))?;
    if created.created {
        record_storage_provider_audit(
            &state,
            admin_audit::storage_provider::BUCKET_CREATED,
            &provider.id,
            &operator_id,
            &tenant_id,
        )
        .await?;
    }

    let readiness = crate::provider_readiness::probe_storage_readiness(
        object_store.as_ref(),
        &provider.bucket,
        &tenant_id,
    )
    .await;

    let default_binding_created =
        ensure_default_binding(&state, &tenant_id, &operator_id, &provider.id).await?;
    let logical_plane_created =
        ensure_default_logical_plane(&state, &tenant_id, &operator_id, &provider.id).await?;

    let logical_bucket_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM dr_drive_logical_bucket
         WHERE tenant_id = $1 AND lifecycle_status = 'active'",
    )
    .bind(&tenant_id)
    .fetch_one(&state.pool)
    .await
    .map_err(|error| {
        map_service_error(DriveServiceError::Internal(format!(
            "count initialized logical buckets failed: {error}"
        )))
    })?;
    let business_binding_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM dr_drive_business_storage_binding
         WHERE tenant_id = $1 AND lifecycle_status = 'active'",
    )
    .bind(&tenant_id)
    .fetch_one(&state.pool)
    .await
    .map_err(|error| {
        map_service_error(DriveServiceError::Internal(format!(
            "count initialized business bindings failed: {error}"
        )))
    })?;

    let quota_ready =
        ensure_tenant_can_allocate_bytes(&SqlQuotaStore::new(state.pool.clone()), &tenant_id, 1)
            .await;

    let probe_ready = readiness.ready
        && quota_ready.is_ok()
        && logical_bucket_count > 0
        && business_binding_count > 0;
    let mut routing_switched = false;
    if adopt_as_default && probe_ready {
        routing_switched =
            adopt_provider_for_tenant(&state, &tenant_id, &operator_id, &provider_id).await?;
    }

    let routing_provider_id: Option<String> = sqlx::query_scalar(
        "SELECT provider_binding.provider_id
         FROM dr_drive_business_storage_binding binding
         INNER JOIN dr_drive_logical_bucket bucket
           ON bucket.id = binding.logical_bucket_id
          AND bucket.tenant_id = binding.tenant_id
          AND bucket.lifecycle_status = 'active'
         INNER JOIN dr_drive_logical_bucket_provider_binding provider_binding
           ON provider_binding.logical_bucket_id = bucket.id
          AND provider_binding.tenant_id = bucket.tenant_id
          AND provider_binding.lifecycle_status = 'active'
         WHERE binding.tenant_id = $1
           AND binding.scope_type = 'tenant'
           AND binding.lifecycle_status = 'active'
         LIMIT 1",
    )
    .bind(&tenant_id)
    .fetch_optional(&state.pool)
    .await
    .map_err(|error| {
        map_service_error(DriveServiceError::Internal(format!(
            "resolve initialized routing provider failed: {error}"
        )))
    })?;

    let mut ready = readiness.ready;
    let mut readiness_error = readiness.readiness_error.clone();
    if let Err(error) = quota_ready {
        ready = false;
        if readiness_error.is_none() {
            readiness_error = Some(format!("tenant quota blocks uploads: {}", error.message()));
        }
    }
    if logical_bucket_count == 0 || business_binding_count == 0 {
        ready = false;
        if readiness_error.is_none() {
            readiness_error =
                Some("logical storage plane is incomplete; re-run initialization".to_string());
        }
    }
    match routing_provider_id.as_deref() {
        Some(routing_provider_id) if routing_provider_id == provider.id.as_str() => {}
        Some(routing_provider_id) => {
            ready = false;
            if readiness_error.is_none() {
                readiness_error = Some(format!(
                    "logical storage plane currently routes to {routing_provider_id}; re-point it to {provider_id} before serving traffic"
                ));
            }
        }
        None => {
            ready = false;
            if readiness_error.is_none() {
                readiness_error = Some(
                    "logical storage plane has no active provider route; re-run initialization"
                        .to_string(),
                );
            }
        }
    }

    record_storage_provider_audit(
        &state,
        if ready {
            admin_audit::storage_provider::INITIALIZED
        } else {
            admin_audit::storage_provider::INITIALIZATION_FAILED
        },
        &provider.id,
        &operator_id,
        &tenant_id,
    )
    .await?;

    Ok(success_item(StorageProviderInitializeResponse {
        provider_id: provider.id,
        bucket: created.bucket,
        bucket_created: created.created,
        bucket_verified: true,
        default_binding_created,
        logical_plane_created,
        routing_switched,
        logical_bucket_count,
        business_binding_count,
        object_write_verified: readiness.object_write_verified,
        object_read_verified: readiness.object_read_verified,
        object_delete_verified: readiness.object_delete_verified,
        multipart_verified: readiness.multipart_verified,
        presigned_upload_verified: readiness.presigned_upload_verified,
        presigned_download_verified: readiness.presigned_download_verified,
        ready,
        routing_provider_id,
        readiness_error,
    }))
}

/// Bootstrap the built-in storage plane: an account per cloud provider kind, its
/// provider configuration, and a usable tenant default binding.
pub(crate) async fn initialize_storage_provider_account_defaults(
    State(state): State<AdminStorageState>,
    Extension(ctx): Extension<DriveRequestContext>,
) -> Result<
    (
        StatusCode,
        StorageListHttpResponse<StorageProviderAccountDefaultResponse>,
    ),
    (StatusCode, Json<ProblemDetail>),
> {
    let tenant_id = ctx.resolve_tenant_id()?;
    let operator_id = ctx.resolve_operator_id()?;

    // Seed the kind catalog *first*, in the same call the operator makes.
    //
    // Every cloud provider below is gated on `kind_is_enabled`, which reads
    // `dr_drive_storage_provider_kind`. Keeping the seed on a separate endpoint
    // meant a fresh plane ran this handler against an **empty** catalog: every
    // vendor took the `continue` below, the response came back 200 with just the
    // local row, the console showed "initialized", and not one provider existed.
    // The failure was silent because nothing errored — there was simply nothing
    // enabled to create.
    //
    // The seed is idempotent and `ON CONFLICT DO NOTHING`, so an operator's own
    // enable/disable decisions survive; a re-run only fills what is missing.
    let kind_service =
        DriveStorageProviderKindService::new(SqlStorageProviderKindStore::new(state.pool.clone()));
    let kinds = kind_service
        .initialize_storage_provider_kinds()
        .await
        .map_err(map_service_error)?;
    // A kind the operator disabled is a decision: it must not come back to life
    // through a bootstrap run, so it is skipped and simply absent from the
    // response.
    let kind_is_enabled = |provider_kind: &str| {
        kinds
            .iter()
            .any(|registry| registry.provider_kind == provider_kind && registry.enabled)
    };

    let mut items = Vec::with_capacity(BUILTIN_CLOUD_PROVIDERS.len() + 1);
    let local_provider_id = local_provider_id_for(&tenant_id);

    // The credential-free kind is settled first: it is what the default binding
    // points at, so it has to exist before the binding is written.
    let local_provider_created = if kind_is_enabled(LOCAL_PROVIDER_KIND) {
        ensure_provider(
            &state,
            &tenant_id,
            &operator_id,
            &local_provider_id,
            LOCAL_PROVIDER_KIND,
            LOCAL_PROVIDER_NAME,
            LOCAL_PROVIDER_ENDPOINT,
            None,
            LOCAL_PROVIDER_BUCKET,
            None,
        )
        .await?
    } else {
        false
    };
    let local_provider_available = if local_provider_created {
        true
    } else {
        kind_is_enabled(LOCAL_PROVIDER_KIND) && provider_exists(&state, &local_provider_id).await?
    };

    for builtin in &BUILTIN_CLOUD_PROVIDERS {
        if !kind_is_enabled(builtin.provider_kind) {
            continue;
        }
        let provider_id = provider_id_for(&tenant_id, builtin.provider_kind);
        // The same contract table `capabilities_for_provider` reads, so the
        // console's editor dropdowns and the server's own capability report can
        // never disagree about what this vendor accepts.
        let kind = parse_storage_provider_kind(builtin.provider_kind).map_err(map_service_error)?;

        // A provider configuration that already exists is a decision, not a gap.
        // It is either the row the database seed installed
        // (`database/seeds/common/002_storage_provider_catalog.sql`, which seeds
        // every vendor with no credential source and no account) or a row the
        // operator already bound an account to. Creating an account-center
        // account here would produce a sealed placeholder nobody references, and
        // re-writing the provider would discard the operator's
        // endpoint/bucket/credential choice. Report the existing row instead so
        // the console shows the real configuration.
        if let Some(existing) = load_provider(&state, &provider_id).await? {
            items.push(StorageProviderAccountDefaultResponse {
                provider_kind: builtin.provider_kind.to_owned(),
                provider_id,
                provider_created: false,
                vendor_code: Some(builtin.vendor_code.to_owned()),
                provider_account_id: existing.provider_account_id,
                account_code: None,
                account_created: false,
                credential_seeded: false,
                credential_fields: Some(vendor_credential_fields_for(builtin)),
                vendor_capabilities: Some(vendor_capability_defaults_for(&kind)),
            });
            continue;
        }

        let (account_id, account_created, credential_seeded) =
            ensure_vendor_account(&state, &tenant_id, &operator_id, builtin).await?;
        let provider_created = ensure_provider(
            &state,
            &tenant_id,
            &operator_id,
            &provider_id,
            builtin.provider_kind,
            builtin.provider_name,
            builtin.endpoint_url,
            Some(builtin.region),
            builtin.bucket,
            Some(&account_id),
        )
        .await?;
        items.push(StorageProviderAccountDefaultResponse {
            provider_kind: builtin.provider_kind.to_owned(),
            provider_id,
            provider_created,
            vendor_code: Some(builtin.vendor_code.to_owned()),
            provider_account_id: Some(account_id),
            account_code: Some(builtin.account_code.to_owned()),
            account_created,
            credential_seeded,
            credential_fields: Some(vendor_credential_fields_for(builtin)),
            vendor_capabilities: Some(vendor_capability_defaults_for(&kind)),
        });
    }

    // The default binding points at the console's *primary* cloud provider, not
    // at the credential-free fallback: a fresh plane should be usable for real
    // objects, and "usable" in the product sense means the vendor the deployment
    // targets. Tencent COS is that vendor for SDKWork.
    //
    // Two guards keep this honest:
    //   * the kind may have been disabled by the operator — a decision, not a
    //     gap — so the binding falls back to `local_filesystem` rather than
    //     pointing at a provider that was never created;
    //   * `ensure_default_binding` itself declines to touch an operator's own
    //     default, so re-running the bootstrap never re-points a live tenant.
    let preferred_default_id = default_provider_id_for(&tenant_id);
    let default_provider_id = if kind_is_enabled(DEFAULT_PROVIDER_KIND)
        && provider_exists(&state, &preferred_default_id).await?
    {
        preferred_default_id
    } else {
        local_provider_id.clone()
    };
    // A `local_filesystem` binding only makes sense when that provider exists;
    // the preferred-provider branch is already existence-checked above.
    if default_provider_id != local_provider_id || local_provider_available {
        ensure_default_binding(&state, &tenant_id, &operator_id, &default_provider_id).await?;
        let _ =
            ensure_default_logical_plane(&state, &tenant_id, &operator_id, &default_provider_id)
                .await?;
    }

    items.push(StorageProviderAccountDefaultResponse {
        provider_kind: LOCAL_PROVIDER_KIND.to_owned(),
        provider_id: local_provider_id.clone(),
        provider_created: local_provider_created,
        vendor_code: None,
        provider_account_id: None,
        account_code: None,
        account_created: false,
        credential_seeded: false,
        credential_fields: None,
        // The credential-free kind exposes neither control, so the console has
        // nothing to offer and no table to consult.
        vendor_capabilities: None,
    });

    record_audit_event(
        &state,
        admin_audit::storage_provider_account::INITIALIZED,
        "storage_provider_account",
        &tenant_id,
        &operator_id,
        &tenant_id,
    )
    .await?;

    Ok((
        StatusCode::CREATED,
        success_list_page_simple(items, ALL_BUILTIN_KINDS_PAGE, None),
    ))
}

// =============================================================================
// Deployment-time bootstrap (environment driven)
// =============================================================================

/// Opt-out switch for the startup bootstrap. Absent means enabled: a fresh
/// deployment should come up with a usable default storage plane.
const BOOTSTRAP_STORAGE_PROVIDERS_ENV: &str = "SDKWORK_DRIVE_BOOTSTRAP_STORAGE_PROVIDERS";
/// Cloud vendor a fresh plane binds as its tenant default (`tencent_cos`).
const DEFAULT_STORAGE_PROVIDER_ENV: &str = "SDKWORK_DRIVE_DEFAULT_STORAGE_PROVIDER";

// There are deliberately NO credential, bucket, region or endpoint variables
// here.
//
// The bootstrap used to read `SDKWORK_DRIVE_TENCENT_COS_SECRET_ID`,
// `..._SECRET_KEY`, `..._BUCKET`, `..._REGION` and `..._ENDPOINT` and seal that
// pair into the account it created. That made the deployment environment a
// second credential authority beside the account center: the console could not
// rotate what the process read, a blank variable silently produced a provider
// that looked configured until a request reached the vendor, and one
// installation-wide variable stood in for what is really a per-tenant
// credential. The account center (`iam_provider_account` +
// `iam_provider_credential`, AES-256-GCM sealed, resolved per request) is the
// only credential source, so the bootstrap now writes structure only: provider
// rows, accounts and bindings. The operator binds a real key pair in the storage
// console.

const TENCENT_COS_PROVIDER_KIND: &str = "tencent_cos";
const STORAGE_BOOTSTRAP_OPERATOR_ID: &str = "sdkwork-storage-bootstrap";
/// Tenant the bootstrap seeds. Defaults to the platform tenant; a deployment
/// whose console administrators belong to a different tenant sets this once so
/// the console sees its own providers. The platform sentinel `0` is normalized
/// to the platform tenant, because providers are read by the caller's tenant and
/// rows written under the sentinel are invisible to every console.
/// Space-type scope → logical bucket key pairs the runtime bootstrap writes.
///
/// This is the runtime twin of `seeds/common/003_logical_storage_buckets.sql`,
/// and it has the same hazard: a type missing here is not an error, it is a
/// silent fallback to the tenant bucket. Keeping the list at module scope is
/// what makes the coverage test below possible, so a new space type cannot be
/// added to the vocabulary without this list being considered.
const BUSINESS_SPACE_TYPE_SCOPES: [(&str, &str); 13] = [
    ("personal", "business"),
    ("team", "business"),
    ("knowledge_base", "business"),
    ("ai_generated", "business"),
    ("im", "business"),
    ("rtc", "business"),
    ("git_repository", "system"),
    ("deployment", "system"),
    ("app_upload", "system"),
    ("notary", "system"),
    ("website", "system"),
    // Documents and certificate bundles are platform-managed content, so the
    // runtime bootstrap routes them exactly like the seed does.
    ("documents", "system"),
    ("certificate", "system"),
];

const BOOTSTRAP_TENANT_ID_ENV: &str = "SDKWORK_DRIVE_BOOTSTRAP_TENANT_ID";

/// Environment inputs for the fresh-deployment storage bootstrap.
///
/// Parsing is separate from the database work so a deployment can assert its
/// effective configuration in a unit test, and so the startup hook can report
/// exactly what it is about to do before it writes anything.
///
/// Note what is *not* here: any credential, bucket, region or endpoint. Those
/// belong to the provider row and its account, not to the deployment
/// environment. The bootstrap writes structure and the operator supplies the
/// key pair through the storage console.
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct StorageBootstrapEnv {
    pub enabled: bool,
    pub tenant_id: String,
    pub default_provider_kind: String,
}

impl StorageBootstrapEnv {
    pub fn from_env() -> Self {
        Self::from_lookup(|key| std::env::var(key).ok())
    }

    pub fn from_lookup(mut lookup: impl FnMut(&str) -> Option<String>) -> Self {
        let enabled = lookup(BOOTSTRAP_STORAGE_PROVIDERS_ENV)
            .map(|raw| {
                !matches!(
                    raw.trim().to_ascii_lowercase().as_str(),
                    "0" | "false" | "no" | "off"
                )
            })
            .unwrap_or(true);
        let mut text = |key: &str| {
            lookup(key)
                .map(|value| value.trim().to_owned())
                .filter(|value| !value.is_empty())
        };
        Self {
            enabled,
            tenant_id: text(BOOTSTRAP_TENANT_ID_ENV)
                .map(|value| {
                    // `0` is the platform *sentinel* used by legacy rows, not an
                    // application tenant: provisioning it left the real console
                    // tenant's storage center empty because Drive reads
                    // providers by the caller's tenant. Seed the platform
                    // tenant instead of writing rows nobody can see.
                    if value == "0" {
                        PLATFORM_TENANT_ID.to_owned()
                    } else {
                        value
                    }
                })
                .unwrap_or_else(|| PLATFORM_TENANT_ID.to_owned()),
            default_provider_kind: text(DEFAULT_STORAGE_PROVIDER_ENV)
                .unwrap_or_else(|| DEFAULT_PROVIDER_KIND.to_owned()),
        }
    }
}

/// What one bootstrap run did, for the startup log line.
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct StorageBootstrapOutcome {
    pub providers_created: usize,
    pub accounts_created: usize,
    pub credentials_seeded: usize,
    pub default_provider_id: Option<String>,
    /// Why the Tencent COS default was not created, when it was requested.
    pub tencent_skipped: Option<String>,
}

/// Bootstrap the built-in storage plane from the process environment.
///
/// This is the startup hook a composing host (platform cloud gateway, Manager,
/// Drive standalone) calls once per process. It is safe on a live installation:
/// it creates only what is missing and never rewrites an existing account or
/// provider, so re-running it after an upgrade is a no-op.
pub async fn bootstrap_storage_provider_defaults_from_env(
    pool: sqlx::PgPool,
    config: AdminStorageConfig,
) -> Result<StorageBootstrapOutcome, String> {
    let env = StorageBootstrapEnv::from_env();
    bootstrap_storage_provider_defaults(&pool, config, &env).await
}

/// Bootstrap the built-in storage plane using an explicit configuration.
pub async fn bootstrap_storage_provider_defaults(
    pool: &sqlx::PgPool,
    config: AdminStorageConfig,
    env: &StorageBootstrapEnv,
) -> Result<StorageBootstrapOutcome, String> {
    let mut outcome = StorageBootstrapOutcome::default();
    if !env.enabled {
        return Ok(outcome);
    }

    let state = AdminStorageState::new(pool.clone(), config);
    let tenant_id = env.tenant_id.as_str();
    let operator_id = STORAGE_BOOTSTRAP_OPERATOR_ID;

    // Seed the kind catalog first: the provider service validates the kind
    // against it, and a fresh database starts with an empty catalog.
    let kinds =
        DriveStorageProviderKindService::new(SqlStorageProviderKindStore::new(pool.clone()))
            .initialize_storage_provider_kinds()
            .await
            .map_err(|error| format!("initialize storage provider kinds failed: {error:?}"))?;
    // A kind the operator disabled is a decision: the bootstrap must not bring
    // it back to life, so it is skipped and simply stays absent.
    let kind_is_enabled = |provider_kind: &str| {
        kinds
            .iter()
            .any(|registry| registry.provider_kind == provider_kind && registry.enabled)
    };

    // The credential-free provider always exists first: it is the fallback the
    // default binding drops back to when the configured cloud provider row was
    // never created.
    let local_provider_id = local_provider_id_for(tenant_id);
    let local_created = if kind_is_enabled(LOCAL_PROVIDER_KIND) {
        ensure_provider(
            &state,
            tenant_id,
            operator_id,
            &local_provider_id,
            LOCAL_PROVIDER_KIND,
            LOCAL_PROVIDER_NAME,
            LOCAL_PROVIDER_ENDPOINT,
            None,
            LOCAL_PROVIDER_BUCKET,
            None,
        )
        .await
        .map_err(bootstrap_problem)?
    } else {
        false
    };
    outcome.providers_created += if local_created { 1 } else { 0 };
    let local_available = local_created
        || (kind_is_enabled(LOCAL_PROVIDER_KIND)
            && provider_exists(&state, &local_provider_id)
                .await
                .map_err(bootstrap_problem)?);

    // One reusable account and one provider configuration per built-in cloud
    // vendor — not only the default vendor. This is what makes the storage
    // console usable on a fresh plane: every supported provider already has an
    // account row the operator can open and replace the credential in, instead
    // of creating the account and the provider configuration by hand first.
    //
    // A provider row that already exists (installed by
    // `database/seeds/common/002_storage_provider_catalog.sql`, or written by an
    // earlier run) is left completely alone: its credential source is either an
    // `env:` reference the operator edits or an account they replaced, and
    // sealing a placeholder account behind it would create a row nothing
    // references. The seed is the primary source of the catalog; this loop is
    // the tenant-specific completion path for deployments whose console tenant
    // is not the seeded platform tenant.
    let mut default_vendor_created_here = false;
    for builtin in &BUILTIN_CLOUD_PROVIDERS {
        if !kind_is_enabled(builtin.provider_kind) {
            continue;
        }
        if provider_exists(&state, &provider_id_for(tenant_id, builtin.provider_kind))
            .await
            .map_err(bootstrap_problem)?
        {
            continue;
        }
        let is_default_vendor = builtin.provider_kind == TENCENT_COS_PROVIDER_KIND;
        // Every vendor — the default one included — is created from the built-in
        // catalog and keeps the unmistakable placeholder credential until the
        // operator binds a real key pair. Endpoint, region and bucket come from
        // the catalog too; they are edited on the provider row in the console,
        // never overridden from the deployment environment.
        let bucket = builtin.bucket;
        let region = builtin.region;
        let endpoint = builtin.endpoint_url;

        let (account_id, account_created, credential_seeded) =
            ensure_vendor_account(&state, tenant_id, operator_id, builtin)
                .await
                .map_err(bootstrap_problem)?;
        let provider_created = ensure_provider(
            &state,
            tenant_id,
            operator_id,
            &provider_id_for(tenant_id, builtin.provider_kind),
            builtin.provider_kind,
            builtin.provider_name,
            endpoint,
            Some(region),
            bucket,
            Some(&account_id),
        )
        .await
        .map_err(bootstrap_problem)?;

        outcome.providers_created += if provider_created { 1 } else { 0 };
        outcome.accounts_created += if account_created { 1 } else { 0 };
        outcome.credentials_seeded += if credential_seeded { 1 } else { 0 };
        if is_default_vendor && provider_created {
            default_vendor_created_here = true;
        }
    }

    // The configured default vendor is the binding target even while it still
    // carries the placeholder credential: the storage-center contract is that
    // the operator only edits that account to complete the integration. The
    // binding falls back to the credential-free provider when the requested
    // vendor was disabled or its row was never created, so the default is never
    // a dangling reference.
    let requested_default_id = provider_id_for(tenant_id, &env.default_provider_kind);
    let mut default_provider_id = local_provider_id.clone();
    if env.default_provider_kind != LOCAL_PROVIDER_KIND
        && provider_exists(&state, &requested_default_id)
            .await
            .map_err(bootstrap_problem)?
    {
        default_provider_id = requested_default_id;
    }
    if default_provider_id != local_provider_id || local_available {
        ensure_default_binding(&state, tenant_id, operator_id, &default_provider_id)
            .await
            .map_err(bootstrap_problem)?;
        let _ = ensure_default_logical_plane(&state, tenant_id, operator_id, &default_provider_id)
            .await
            .map_err(bootstrap_problem)?;
    }
    // Every catalog vendor this run created — the default one included — carries
    // the placeholder key pair, because a credential can only arrive through the
    // console binding flow. Say so once, naming the action the operator owes,
    // instead of leaving them to discover it when the first upload fails.
    if default_vendor_created_here && env.default_provider_kind == TENCENT_COS_PROVIDER_KIND {
        outcome.tencent_skipped = Some(
            "the Tencent Cloud COS account was created with its placeholder credential; bind a \
             real key pair in the storage console (/admin/storage/providers) before serving \
             uploads"
                .to_owned(),
        );
    }
    outcome.default_provider_id = Some(default_provider_id);
    Ok(outcome)
}

fn bootstrap_problem((status, _problem): (StatusCode, Json<ProblemDetail>)) -> String {
    format!(
        "storage provider bootstrap request failed with HTTP {}",
        status.as_u16()
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use sdkwork_drive_workspace_service::application::storage_provider_kind_service::BUILTIN_STORAGE_PROVIDER_KIND_CATALOG;
    use std::collections::HashMap;

    /// Every bindable space type must have a runtime default route.
    ///
    /// The vocabulary itself lives in the space/node DDL checks, the binding
    /// purpose check, `validate_storage_binding_space_type` and the console
    /// catalog. This list is the sixth copy, and it is the only one whose
    /// absence is silent rather than a rejection: a type with no row here writes
    /// to the tenant bucket instead of its own route. The count is asserted on
    /// purpose — adding a space type is supposed to make this test fail until the
    /// route is decided.
    #[test]
    fn bootstrap_routes_every_bindable_space_type() {
        let mut seen = std::collections::BTreeSet::new();
        for (scope, bucket) in BUSINESS_SPACE_TYPE_SCOPES {
            assert!(
                seen.insert(scope),
                "duplicate space type in bootstrap: {scope}"
            );
            assert!(
                bucket == "business" || bucket == "system",
                "{scope} routes to unknown logical bucket {bucket}"
            );
        }
        assert_eq!(seen.len(), 13, "every space type needs a bootstrap route");
        for required in ["documents", "certificate"] {
            assert!(
                seen.contains(required),
                "{required} has no runtime default storage route"
            );
        }
    }

    fn env_map(pairs: &[(&str, &str)]) -> impl FnMut(&str) -> Option<String> {
        let map = pairs
            .iter()
            .map(|(key, value)| ((*key).to_owned(), (*value).to_owned()))
            .collect::<HashMap<String, String>>();
        move |key: &str| map.get(key).cloned()
    }

    #[test]
    fn storage_bootstrap_defaults_to_tencent_cos_and_enabled() {
        let env = StorageBootstrapEnv::from_lookup(env_map(&[]));
        assert!(env.enabled, "a fresh deployment bootstraps by default");
        assert_eq!(env.tenant_id, PLATFORM_TENANT_ID);
        assert_eq!(env.default_provider_kind, TENCENT_COS_PROVIDER_KIND);
    }

    /// The deployment environment must not configure storage credentials,
    /// buckets, regions or endpoints.
    ///
    /// This replaces `storage_bootstrap_reads_the_tencent_commercial_configuration`,
    /// which asserted the opposite and had to be deleted along with the code it
    /// covered: a container-carried COS key pair competed with the tenant's
    /// account-center credential, could not be rotated from the console, and —
    /// when the variable was blank, which is what the shipped compose file did —
    /// produced a provider that looked configured until the vendor answered
    /// `AccessDenied`. These variables are now ignored entirely.
    #[test]
    fn storage_bootstrap_ignores_credential_and_target_environment_variables() {
        let env = StorageBootstrapEnv::from_lookup(env_map(&[
            ("SDKWORK_DRIVE_TENCENT_COS_SECRET_ID", " AKIDREAL "),
            ("SDKWORK_DRIVE_TENCENT_COS_SECRET_KEY", "REALSECRET"),
            (
                "SDKWORK_DRIVE_TENCENT_COS_BUCKET",
                "sdkwork-prod-1250000000",
            ),
            ("SDKWORK_DRIVE_TENCENT_COS_REGION", "ap-shanghai"),
            (
                "SDKWORK_DRIVE_TENCENT_COS_ENDPOINT",
                "https://cos.ap-shanghai.myqcloud.com",
            ),
        ]));

        // Only the three structural switches survive; a credential carried in the
        // environment changes nothing about the plane this run will build.
        assert!(env.enabled);
        assert_eq!(env.tenant_id, PLATFORM_TENANT_ID);
        assert_eq!(env.default_provider_kind, TENCENT_COS_PROVIDER_KIND);
    }

    #[test]
    fn storage_bootstrap_can_be_disabled_and_retargeted() {
        let env = StorageBootstrapEnv::from_lookup(env_map(&[
            ("SDKWORK_DRIVE_BOOTSTRAP_STORAGE_PROVIDERS", "false"),
            ("SDKWORK_DRIVE_DEFAULT_STORAGE_PROVIDER", "aliyun_oss"),
            ("SDKWORK_DRIVE_BOOTSTRAP_TENANT_ID", "100001"),
        ]));
        assert!(!env.enabled);
        assert_eq!(env.default_provider_kind, "aliyun_oss");
        assert_eq!(
            env.tenant_id, "100001",
            "a deployment seeds the tenant its console administrators belong to"
        );
    }

    #[test]
    fn storage_bootstrap_normalizes_the_sentinel_tenant_to_the_platform_tenant() {
        let env = StorageBootstrapEnv::from_lookup(env_map(&[(
            "SDKWORK_DRIVE_BOOTSTRAP_TENANT_ID",
            "0",
        )]));
        assert_eq!(
            env.tenant_id, PLATFORM_TENANT_ID,
            "provider rows written under the platform sentinel are invisible to every console"
        );
    }

    /// The placeholder must be recognisable *as* a placeholder by the operator who
    /// opens the account in the console. A value that merely happens to be fake is
    /// not enough: the whole point is that a real key can be told apart at a
    /// glance, so a real key pasted into this table would fail the suite.
    fn is_recognisable_placeholder(value: &str) -> bool {
        let upper = value.to_ascii_uppercase();
        upper.contains("PLACEHOLDER") || upper.contains("EXAMPLE")
    }

    /// Mirrors `ck_iam_provider_account_vendor_code` in the IAM baseline DDL.
    fn matches_vendor_code_contract(value: &str) -> bool {
        let mut chars = value.chars();
        match chars.next() {
            Some(first) if first.is_ascii_lowercase() => {}
            _ => return false,
        }
        let rest = chars.collect::<Vec<_>>();
        (2..=32).contains(&(rest.len() + 1))
            && rest
                .iter()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || *c == '_')
    }

    /// Mirrors `ck_iam_provider_account_account_code` in the IAM baseline DDL.
    fn matches_account_code_contract(value: &str) -> bool {
        let mut chars = value.chars();
        match chars.next() {
            Some(first) if first.is_ascii_lowercase() || first.is_ascii_digit() => {}
            _ => return false,
        }
        let rest = chars.collect::<Vec<_>>();
        (2..=64).contains(&(rest.len() + 1))
            && rest.iter().all(|c| {
                c.is_ascii_lowercase() || c.is_ascii_digit() || *c == '_' || *c == '.' || *c == '-'
            })
    }

    /// Mirrors the non-filesystem branch of `ck_dr_drive_storage_provider_bucket`.
    ///
    /// The reserved-name branches (`xn--`, `sthree-`, `-s3alias`, …) are left out
    /// on purpose: no built-in row is anywhere near one, and modelling them here
    /// would only restate the DDL.
    fn matches_bucket_contract(value: &str) -> bool {
        let len = value.len();
        if !(3..=63).contains(&len) {
            return false;
        }
        let is_lower_alnum = |byte: u8| byte.is_ascii_lowercase() || byte.is_ascii_digit();
        let bytes = value.as_bytes();
        if !is_lower_alnum(bytes[0]) || !is_lower_alnum(bytes[len - 1]) {
            return false;
        }
        if !value
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '.' || c == '-')
        {
            return false;
        }
        !value.contains("..") && !value.contains(".-") && !value.contains("-.")
    }

    #[test]
    fn every_builtin_cloud_provider_names_a_real_domain_kind_exactly_once() {
        let kinds = BUILTIN_CLOUD_PROVIDERS
            .iter()
            .map(|builtin| builtin.provider_kind)
            .collect::<Vec<_>>();

        let mut unique = kinds.clone();
        unique.sort_unstable();
        unique.dedup();
        assert_eq!(
            unique.len(),
            kinds.len(),
            "two built-in rows claim the same provider kind, so one would shadow the other: {kinds:?}"
        );

        for kind in &kinds {
            assert!(
                parse_storage_provider_kind(kind).is_ok(),
                "{kind} is not a domain provider kind; a bootstrap run would fail on it"
            );
        }

        // `local_filesystem` is settled separately (it has no account), so it must
        // not also appear here.
        assert!(
            !kinds.contains(&LOCAL_PROVIDER_KIND),
            "the credential-free kind must be handled by the local branch only"
        );
    }

    #[test]
    fn account_codes_are_stable_and_distinct_so_a_rerun_recognises_its_own_rows() {
        let codes = BUILTIN_CLOUD_PROVIDERS
            .iter()
            .map(|builtin| builtin.account_code)
            .collect::<Vec<_>>();

        let mut unique = codes.clone();
        unique.sort_unstable();
        unique.dedup();
        assert_eq!(
            unique.len(),
            codes.len(),
            "duplicate account codes make two kinds share one account: {codes:?}"
        );

        for builtin in &BUILTIN_CLOUD_PROVIDERS {
            assert!(
                matches_vendor_code_contract(builtin.vendor_code),
                "{} has vendor_code {:?}, which the IAM CHECK would reject",
                builtin.provider_kind,
                builtin.vendor_code
            );
            assert!(
                matches_account_code_contract(builtin.account_code),
                "{} has account_code {:?}, which the IAM CHECK would reject",
                builtin.provider_kind,
                builtin.account_code
            );
            assert_eq!(
                builtin.account_display_name.trim(),
                builtin.account_display_name,
                "{} has an untrimmed display name, which the IAM CHECK would reject",
                builtin.provider_kind
            );
            assert!(
                (1..=128).contains(&builtin.account_display_name.chars().count()),
                "{} has a display name outside the IAM length bound",
                builtin.provider_kind
            );
        }
    }

    #[test]
    fn provider_ids_are_deterministic_prefixed_and_distinct() {
        for builtin in &BUILTIN_CLOUD_PROVIDERS {
            let id = provider_id_for(PLATFORM_TENANT_ID, builtin.provider_kind);
            assert_eq!(
                id,
                provider_id_for(PLATFORM_TENANT_ID, builtin.provider_kind),
                "an unstable provider id would create a second provider on every run"
            );
            assert!(
                id.starts_with(BUILTIN_PROVIDER_ID_PREFIX),
                "{id} is not namespaced, so an operator cannot tell it from a hand-made row"
            );
            assert_ne!(id, local_provider_id_for(PLATFORM_TENANT_ID));
            assert!(
                !id.contains('_'),
                "{id} leaks an underscore; ids are kebab-cased from the kind"
            );
        }

        // The id is the idempotency key, so the mapping has to be injective.
        let ids = BUILTIN_CLOUD_PROVIDERS
            .iter()
            .map(|builtin| provider_id_for(PLATFORM_TENANT_ID, builtin.provider_kind))
            .collect::<Vec<_>>();
        let mut unique = ids.clone();
        unique.sort_unstable();
        unique.dedup();
        assert_eq!(unique.len(), ids.len(), "provider id collision: {ids:?}");

        assert_eq!(
            provider_id_for(PLATFORM_TENANT_ID, "tencent_cos"),
            "builtin-storage-provider-100001-tencent-cos"
        );
    }

    /// Two international vendor kinds plus a realistic tenant id exceed the
    /// `VARCHAR(64)` primary key, which rolled the entire bootstrap back. The
    /// fallback must stay deterministic and injective.
    #[test]
    fn a_long_builtin_provider_id_is_shortened_deterministically() {
        for kind in ["alibaba_cloud_international", "tencent_cloud_international"] {
            let id = provider_id_for("tenant-storage", kind);
            assert!(
                id.len() <= 64,
                "{kind} produced a {} character id: {id}",
                id.len()
            );
            assert_eq!(id, provider_id_for("tenant-storage", kind));
            assert!(id.starts_with("builtin-storage-provider-tenant-storage-"));
        }
        assert_ne!(
            provider_id_for("tenant-storage", "alibaba_cloud_international"),
            provider_id_for("tenant-storage", "tencent_cloud_international"),
            "the shortened ids must still be injective"
        );
        assert_eq!(
            provider_id_for("100001", "tencent_cos"),
            "builtin-storage-provider-100001-tencent-cos",
            "short ids must keep their historical spelling"
        );
    }

    /// Provider ids are global while provider rows are tenant-scoped, so every
    /// tenant gets its own qualified id. Reusing one tenant's id for another is
    /// rejected as a cross-tenant conflict and would leave that tenant's storage
    /// console empty.
    #[test]
    fn every_tenant_gets_tenant_qualified_provider_ids() {
        let platform_id = default_provider_id_for(PLATFORM_TENANT_ID);
        let tenant_id = default_provider_id_for("200002");

        assert_ne!(platform_id, tenant_id);
        assert_eq!(tenant_id, default_provider_id_for("200002"));
        assert!(tenant_id.starts_with(BUILTIN_PROVIDER_ID_PREFIX));
        assert!(tenant_id.contains("200002"));
        assert_ne!(
            tenant_id,
            provider_id_for("200002", LOCAL_PROVIDER_KIND),
            "two kinds in one tenant must not collide"
        );
        assert_eq!(
            local_provider_id_for("200002"),
            provider_id_for("200002", LOCAL_PROVIDER_KIND)
        );
    }

    #[test]
    fn placeholder_credentials_keep_each_vendors_key_shape_and_are_not_identical() {
        for builtin in &BUILTIN_CLOUD_PROVIDERS {
            assert!(
                is_recognisable_placeholder(builtin.access_key_id),
                "{} ships access key id {:?}, which a reader could mistake for a real key",
                builtin.provider_kind,
                builtin.access_key_id
            );
            assert!(
                is_recognisable_placeholder(builtin.secret_access_key),
                "{} ships a secret access key that is not marked as a placeholder",
                builtin.provider_kind
            );
            assert!(
                !builtin.access_key_id.is_empty()
                    && !builtin.secret_access_key.is_empty()
                    && builtin.access_key_id != builtin.secret_access_key,
                "{} needs a pair of distinct, non-empty placeholder values",
                builtin.provider_kind
            );

            // The vendor shape is the requirement: an operator should see
            // "LTAI…" next to OSS and "AKIA…" next to S3 without reading docs.
            let expected_prefix = match builtin.vendor_code {
                // Distinctive, documented AK prefixes.
                "aws" => Some("AKIA"),
                "aliyun" => Some("LTAI"),
                "tencent" => Some("AKID"),
                "google" => Some("GOOG"),
                "baidu" => Some("ALTAK"),
                "kingsoft" => Some("AKLT"),
                "scaleway" => Some("SCW"),
                "minio" => Some("minioadmin"),
                // Huawei OBS, Volcengine TOS, Qiniu Kodo, China Mobile Ecloud,
                // China Telecom Eos, China Unicom Wo, Cloudflare R2, Backblaze
                // B2, Wasabi, DigitalOcean Spaces, Linode, Vultr, Oracle OCI, and
                // IBM COS access keys carry no portable distinguishing prefix, so
                // the placeholder marker above is the whole signal there.
                "huawei" | "volcengine" | "qiniu" | "china_mobile" | "china_telecom"
                | "china_unicom" | "cloudflare" | "backblaze" | "wasabi" | "digitalocean"
                | "linode" | "vultr" | "oracle" | "ibm" => None,
                other => panic!("{other} has no documented placeholder shape"),
            };
            if let Some(prefix) = expected_prefix {
                assert!(
                    builtin.access_key_id.starts_with(prefix),
                    "{} must use the {prefix} key shape, got {:?}",
                    builtin.provider_kind,
                    builtin.access_key_id
                );
            }
        }
    }

    /// A bootstrapped provider must arrive *complete*: the operator replaces a
    /// credential, not a configuration. That promise is only real if the kind
    /// the bootstrap targets has a default encryption mode and storage class to
    /// write — an empty vendor table would silently leave the field unset and
    /// the operator would meet an empty control in the editor.
    #[test]
    fn every_bootstrapped_cloud_kind_has_a_default_sse_mode_and_storage_class() {
        for builtin in &BUILTIN_CLOUD_PROVIDERS {
            let kind = parse_storage_provider_kind(builtin.provider_kind)
                .expect("bootstrap kind must parse");
            assert_eq!(
                kind.as_str(),
                builtin.provider_kind,
                "the parsed kind must round-trip its own key"
            );
            assert!(
                !kind.supported_sse_modes().is_empty(),
                "{} would bootstrap with no encryption-mode default",
                builtin.provider_kind
            );
            assert!(
                !kind.supported_storage_classes().is_empty(),
                "{} would bootstrap with no storage-class default",
                builtin.provider_kind
            );
            // The first entry is what the bootstrap writes, so it has to be a
            // value the vendor actually accepts.
            assert!(
                !kind.supported_sse_modes()[0].is_empty(),
                "{} leads with an empty SSE mode",
                builtin.provider_kind
            );
            assert!(
                !kind.supported_storage_classes()[0].is_empty(),
                "{} leads with an empty storage class",
                builtin.provider_kind
            );
        }
    }

    /// Tencent is the deployment's default vendor, so its bootstrapped row must
    /// carry Tencent's own vocabulary — not AWS's. This is the concrete case the
    /// shared-generic-list defect used to get wrong.
    #[test]
    fn the_default_vendor_bootstraps_with_its_own_vendor_defaults() {
        let kind = parse_storage_provider_kind(DEFAULT_PROVIDER_KIND)
            .expect("default provider kind must parse");
        let sse = kind.supported_sse_modes();
        assert!(
            sse.contains(&"KMS") && sse.contains(&"AES256"),
            "Tencent must offer KMS and AES256, got {sse:?}"
        );
        assert!(
            !sse.contains(&"aws:kms"),
            "Tencent must not be offered AWS's aws:kms token"
        );
        assert_eq!(kind.supported_storage_classes()[0], "STANDARD");
    }

    /// The response the console actually receives must carry the vendor's
    /// capability vocabulary, not just the row the server writes.
    ///
    /// This is the half of the contract a unit test on the kind would miss: the
    /// bootstrap could resolve the right defaults and still serialize an empty
    /// or mismatched payload, and the console's dropdowns would fall back to
    /// their own list — reinstating the drift with no red test.
    #[test]
    fn the_bootstrap_response_payload_carries_the_vendors_capabilities() {
        for builtin in &BUILTIN_CLOUD_PROVIDERS {
            let kind = parse_storage_provider_kind(builtin.provider_kind)
                .expect("bootstrap kind must parse");

            // Call the very function the handler calls, so this test and the
            // handler cannot drift *from each other* by each carrying a private
            // copy of the mapping.
            //
            // Scope, stated honestly: this does not prove the handler still
            // calls it — the handler is an async fn over DB state and cannot be
            // invoked here, so a mutation that inlined a hard-coded payload
            // would leave this green. What it does prove is that the contract
            // table answers non-empty, per-vendor, ordered defaults for all 24
            // built-ins, which is what an empty console dropdown would need.
            let payload = vendor_capability_defaults_for(&kind);

            assert!(
                !payload.server_side_encryption_modes.is_empty()
                    && !payload.storage_classes.is_empty(),
                "{} would serialize an empty capability payload",
                builtin.provider_kind
            );
            assert_eq!(
                payload.server_side_encryption_modes,
                kind.supported_sse_modes()
                    .iter()
                    .map(|mode| (*mode).to_owned())
                    .collect::<Vec<_>>(),
                "{} would serialize an SSE list that disagrees with the contract",
                builtin.provider_kind
            );
            assert_eq!(
                payload.storage_classes,
                kind.supported_storage_classes()
                    .iter()
                    .map(|class| (*class).to_owned())
                    .collect::<Vec<_>>(),
                "{} would serialize a storage-class list that disagrees with the contract",
                builtin.provider_kind
            );
        }
    }

    /// The default vendor's payload must lead with Tencent's own values, since
    /// those are what the editor pre-selects for the provider a fresh plane
    /// points at.
    #[test]
    fn the_default_vendors_payload_leads_with_tencent_values() {
        let kind = parse_storage_provider_kind(DEFAULT_PROVIDER_KIND)
            .expect("default provider kind must parse");
        let payload = vendor_capability_defaults_for(&kind);
        assert_eq!(payload.server_side_encryption_modes[0], "AES256");
        assert!(payload
            .server_side_encryption_modes
            .contains(&"KMS".to_owned()));
        assert!(!payload
            .server_side_encryption_modes
            .contains(&"aws:kms".to_owned()));
        assert_eq!(payload.storage_classes[0], "STANDARD");
    }

    /// The handler is an async fn over live DB state, so no unit test can call
    /// it and observe which factory it used. This reads the handler's own source
    /// instead and pins the two things that matter:
    ///
    /// 1. it builds `vendor_capabilities` through the shared factory, not by
    ///    inlining a list;
    /// 2. it does not carry a hard-coded `["AES256"]`-style literal, which is
    ///    exactly what a "make the dropdowns stop being empty" drive-by fix
    ///    looks like — and which would hand every vendor one generic list, the
    ///    defect the whole vendor table exists to prevent.
    ///
    /// The check is deliberately structural: it asserts the *shape* of the
    /// handler body, so a mutation that inlines a fixed payload goes red here
    /// even though the behavioural test above cannot see it.
    #[test]
    fn the_handler_derives_capabilities_from_the_contract_not_an_inline_list() {
        let source = include_str!("provider_account_defaults.rs");
        let handler = source
            .split("pub(crate) async fn initialize_storage_provider_account_defaults")
            .nth(1)
            .expect("handler must exist");
        // Stop before the test module, so this test's own string literals cannot
        // satisfy the assertions below.
        let handler = handler
            .split("#[cfg(test)]")
            .next()
            .expect("handler body must precede the test module");

        assert!(
            handler.contains("vendor_capabilities: Some(vendor_capability_defaults_for("),
            "the handler must derive vendor capabilities through the shared factory; \
             an inlined payload cannot be kept in step with the contract table"
        );
        assert!(
            !handler.contains("vendor_capability_defaults_for(&kind) =>")
                && !handler.contains("server_side_encryption_modes: vec!["),
            "the handler must not hard-code a capability list; every vendor's values \
             come from the contract table"
        );
    }

    #[test]
    fn bootstrap_provider_rows_satisfy_the_storage_ddl_contracts() {
        for builtin in &BUILTIN_CLOUD_PROVIDERS {
            assert!(
                builtin.endpoint_url.starts_with("https://"),
                "{} must bootstrap a TLS endpoint",
                builtin.provider_kind
            );
            assert!(
                matches_bucket_contract(builtin.bucket),
                "{} has bucket {:?}, which the storage CHECK would reject",
                builtin.provider_kind,
                builtin.bucket
            );
            assert!(!builtin.region.is_empty());
            assert_eq!(builtin.provider_name.trim(), builtin.provider_name);
        }

        // The credential-free default carries the `file://` endpoint the DDL
        // demands of a filesystem provider (`strict_tls = FALSE OR endpoint_url
        // ~* '^(https|file)://'` is satisfied either way by a `file://` URL).
        assert!(LOCAL_PROVIDER_ENDPOINT.starts_with("file://"));
        assert!(
            !LOCAL_PROVIDER_ENDPOINT.contains(char::is_whitespace),
            "the storage DDL rejects whitespace in endpoint_url"
        );
        assert!(
            matches_bucket_contract(LOCAL_PROVIDER_BUCKET),
            "the local provider's bucket is a legal non-filesystem bucket name too"
        );
        assert_eq!(LOCAL_PROVIDER_NAME.trim(), LOCAL_PROVIDER_NAME);

        // The local provider follows the same id derivation as every other
        // built-in row, so the whole built-in set is recognisable by one prefix.
        assert_eq!(
            local_provider_id_for(PLATFORM_TENANT_ID),
            provider_id_for(PLATFORM_TENANT_ID, LOCAL_PROVIDER_KIND)
        );
        assert!(local_provider_id_for(PLATFORM_TENANT_ID).starts_with(BUILTIN_PROVIDER_ID_PREFIX));
    }

    /// Every built-in vendor ships its own credential-field vocabulary, so the
    /// console labels the key pair the way that vendor does. A row that shipped
    /// empty labels would render an unlabelled form the operator has to guess at.
    #[test]
    fn every_builtin_cloud_provider_names_its_credential_fields() {
        for builtin in &BUILTIN_CLOUD_PROVIDERS {
            let fields = &builtin.credential_fields;
            assert!(
                !fields.access_key_label.trim().is_empty(),
                "{} ships no access-key label",
                builtin.provider_kind
            );
            assert!(
                !fields.secret_key_label.trim().is_empty(),
                "{} ships no secret-key label",
                builtin.provider_kind
            );
            assert_ne!(
                fields.access_key_label, fields.secret_key_label,
                "{} labels both halves of the pair identically, so the operator cannot tell them apart",
                builtin.provider_kind
            );
            // Env names have to be usable as environment variables; a lowercase
            // or space-bearing name would be silently unusable in a shell.
            for env_name in [fields.default_env_access_key, fields.default_env_secret_key] {
                assert!(
                    !env_name.is_empty()
                        && env_name
                            .chars()
                            .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '_'),
                    "{} ships env name {env_name:?}, which is not a valid env var name",
                    builtin.provider_kind
                );
            }
            assert!(
                fields.console_url.starts_with("https://"),
                "{}'s console link is not TLS, so pasting a key over it would be unsafe",
                builtin.provider_kind
            );
            // Tencent's pair is the one SDKWork's default provider uses; pin its
            // vocabulary so a rename cannot silently reach the console.
            if builtin.provider_kind == DEFAULT_PROVIDER_KIND {
                assert_eq!(fields.access_key_label, "SecretId");
                assert_eq!(fields.secret_key_label, "SecretKey");
            }
        }
    }

    /// The tenant default binding points at the console's primary cloud provider
    /// (Tencent COS) so a fresh plane can store real objects; the row it points
    /// at must actually exist in the built-in table, or the binding would dangle.
    #[test]
    fn default_provider_targets_a_known_builtin_cloud_provider() {
        let tencent = BUILTIN_CLOUD_PROVIDERS
            .iter()
            .find(|builtin| builtin.provider_kind == DEFAULT_PROVIDER_KIND)
            .unwrap_or_else(|| {
                panic!(
                    "the default provider kind {DEFAULT_PROVIDER_KIND} has no built-in row, \
                     so the default binding would point at a provider that is never created"
                )
            });

        assert_eq!(
            default_provider_id_for(PLATFORM_TENANT_ID),
            provider_id_for(PLATFORM_TENANT_ID, tencent.provider_kind),
            "the default provider id must be the same derivation every other built-in row uses"
        );
        assert_ne!(
            default_provider_id_for(PLATFORM_TENANT_ID),
            local_provider_id_for(PLATFORM_TENANT_ID),
            "the default must be a cloud provider, not the credential-free fallback"
        );
        assert_eq!(tencent.vendor_code, "tencent");
    }

    /// The database seed and this module's built-in table describe the same
    /// catalog twice (SQL cannot read Rust constants), so the two have to be
    /// pinned together or an endpoint/bucket/credential change in one of them
    /// silently ships a console and a database that disagree.
    #[test]
    fn database_seed_pins_the_builtin_storage_provider_contract() {
        let seed = include_str!("../../../database/seeds/common/002_storage_provider_catalog.sql");

        for (provider_kind, display_name, sort_order) in BUILTIN_STORAGE_PROVIDER_KIND_CATALOG {
            let kind_row = format!("('{provider_kind}', '{display_name}', TRUE, {sort_order})");
            assert!(
                seed.contains(&kind_row),
                "the database seed is missing the kind catalog row {kind_row}"
            );
        }

        for builtin in &BUILTIN_CLOUD_PROVIDERS {
            let provider_id = provider_id_for(PLATFORM_TENANT_ID, builtin.provider_kind);
            for fragment in [
                format!("'{provider_id}'"),
                format!("'{}'", builtin.provider_kind),
                format!("'{}'", builtin.provider_name),
                format!("'{}'", builtin.endpoint_url),
                format!("'{}'", builtin.region),
                format!("'{}'", builtin.bucket),
            ] {
                assert!(
                    seed.contains(&fragment),
                    "the database seed does not install {fragment} for {}",
                    builtin.provider_kind
                );
            }
        }

        // The seed must NOT install an `env:` credential reference for any
        // vendor.
        //
        // This assertion replaces an earlier one that required exactly the
        // opposite and thereby pinned the production defect in place: the seed
        // pointed all 25 providers at process environment variables, so a
        // provider's key pair could come from a container variable the console
        // knew nothing about. With the variables blank (the shipped default),
        // the storage-center "initialize" action failed as a vendor
        // `AccessDenied` — reported to the operator as a 422 on the storage
        // target — while the database and the console both said the provider was
        // configured. Storage credentials belong to the tenant's provider
        // account, sealed in `iam_provider_credential`.
        assert!(
            !seed.contains("'env:"),
            "the database seed must not source storage credentials from the process environment"
        );
        let seeded_env_refs = seed.matches("'env:").count();
        assert_eq!(
            seeded_env_refs, 0,
            "every seeded provider must bind a provider account instead of an env: ref"
        );

        // The credential-free fallback ships in the same seed, so a database
        // without any cloud key can still store objects.
        assert!(seed.contains(&format!("'{}'", local_provider_id_for(PLATFORM_TENANT_ID))));
        assert!(seed.contains(&format!("'{LOCAL_PROVIDER_ENDPOINT}'")));
        assert!(seed.contains(&format!("'{LOCAL_PROVIDER_BUCKET}'")));

        // The tenant default binding, as the binding routes derive it, must
        // point at Tencent COS so the seeded database is usable immediately.
        assert!(seed.contains(&format!("'default:tenant:{PLATFORM_TENANT_ID}'")));
        assert!(seed.contains(&format!("'sdkwork-drive/v1/tenants/{PLATFORM_TENANT_ID}'")));
        assert!(seed.contains(&format!(
            "'{}'",
            default_provider_id_for(PLATFORM_TENANT_ID)
        )));
    }

    /// The seed has to be wired into the lifecycle module, otherwise it never
    /// executes on install/upgrade no matter how complete its contents are.
    #[test]
    fn database_seed_is_registered_in_the_standard_seed_profile() {
        let manifest = include_str!("../../../database/seeds/seed.manifest.json");
        assert!(
            manifest.contains("\"common/002_storage_provider_catalog.sql\""),
            "the storage provider catalog seed must be part of a seed profile"
        );
    }
}
