use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Debug, Clone, Default)]
pub struct RotateStorageProviderCredentialRequest {
    /// Drive storage credential reference. Provision a provider account (providerAccountId) to have the key pair sealed in the account center; that is the supported path and the one the console uses. Otherwise supported forms are plain:<accessKeyId>:<secretAccessKey>[:<sessionToken>], secret:<ref>, kms:<ref>, or vault:<ref>; secret/kms/vault refs are materialized at runtime from SDKWORK_DRIVE_STORAGE_CREDENTIAL__<sanitized_ref>__ACCESS_KEY_ID, __SECRET_ACCESS_KEY, and optional __SESSION_TOKEN environment variables. An env:<accessKeyEnv>:<secretKeyEnv> reference is rejected: the process environment is not a tenant-scoped credential store.
    #[serde(rename = "credentialRef")]
    pub credential_ref: String,
}
