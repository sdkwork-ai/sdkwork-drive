use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Debug, Clone, Default)]
pub struct UpdateStorageProviderRequest {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,

    #[serde(rename = "endpointUrl")]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub endpoint_url: Option<String>,

    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub region: Option<String>,

    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bucket: Option<String>,

    #[serde(rename = "pathStyle")]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path_style: Option<bool>,

    /// Drive storage credential reference. Provision a provider account (providerAccountId) to have the key pair sealed in the account center; that is the supported path and the one the console uses. Otherwise supported forms are plain:<accessKeyId>:<secretAccessKey>[:<sessionToken>], secret:<ref>, kms:<ref>, or vault:<ref>; secret/kms/vault refs are materialized at runtime from SDKWORK_DRIVE_STORAGE_CREDENTIAL__<sanitized_ref>__ACCESS_KEY_ID, __SECRET_ACCESS_KEY, and optional __SESSION_TOKEN environment variables. An env:<accessKeyEnv>:<secretKeyEnv> reference is rejected: the process environment is not a tenant-scoped credential store.
    #[serde(rename = "credentialRef")]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub credential_ref: Option<String>,

    #[serde(rename = "serverSideEncryptionMode")]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub server_side_encryption_mode: Option<String>,

    #[serde(rename = "defaultStorageClass")]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default_storage_class: Option<String>,

    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status: Option<String>,

    /// Provider-level TLS policy. HTTPS endpoints default to true, private HTTP endpoints default to false, and true requires an HTTPS endpoint.
    #[serde(rename = "strictTls")]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub strict_tls: Option<bool>,

    /// Reference to a reusable service-provider account held by the platform account center (iam_provider_account). Mutually exclusive with credentialRef; the credential material is resolved from the account center at runtime, so an account rotation applies to every consumer at once. On update, an empty string explicitly clears the account reference (switching to credentialRef also clears it).
    #[serde(rename = "providerAccountId")]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provider_account_id: Option<String>,
}
