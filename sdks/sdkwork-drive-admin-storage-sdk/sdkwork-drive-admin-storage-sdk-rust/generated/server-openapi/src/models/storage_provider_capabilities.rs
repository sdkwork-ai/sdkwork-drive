use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Debug, Clone, Default)]
pub struct StorageProviderCapabilities {
    #[serde(rename = "providerId")]
    pub provider_id: String,

    #[serde(rename = "providerKind")]
    pub provider_kind: String,

    #[serde(rename = "supportsMultipartUpload")]
    pub supports_multipart_upload: bool,

    #[serde(rename = "supportsPresignedUploadPart")]
    pub supports_presigned_upload_part: bool,

    #[serde(rename = "supportsPresignedDownload")]
    pub supports_presigned_download: bool,

    #[serde(rename = "supportsServerSideEncryption")]
    pub supports_server_side_encryption: bool,

    #[serde(rename = "supportsStorageClass")]
    pub supports_storage_class: bool,

    #[serde(rename = "supportsCredentialRotation")]
    pub supports_credential_rotation: bool,

    /// Whether the vendor implements the S3 bucket CORS API. False for local storage and for vendors that only accept CORS through their own admin/JSON API (for example MinIO or Google Cloud Storage); the console hides the action in that case.
    #[serde(rename = "supportsBucketCors")]
    pub supports_bucket_cors: bool,

    /// Vendor-documented maximum number of CORS rules per bucket; 0 when unsupported.
    #[serde(rename = "bucketCorsMaxRules")]
    pub bucket_cors_max_rules: i64,

    #[serde(rename = "supportedServerSideEncryptionModes")]
    pub supported_server_side_encryption_modes: Vec<String>,

    #[serde(rename = "supportedStorageClasses")]
    pub supported_storage_classes: Vec<String>,
}
