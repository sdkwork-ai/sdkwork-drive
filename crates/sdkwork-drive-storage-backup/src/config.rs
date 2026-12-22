use crate::request::{normalize_prefix, ObjectStorageBackupRequest};
use crate::BackupError;
use sdkwork_drive_storage_contract::{
    validate_s3_bucket_name, validate_s3_region_token, DriveStorageCredentialSnapshot,
    DriveStorageProviderKind,
};
use sdkwork_drive_storage_s3::S3StoreConfig;
use std::fmt;
use std::path::Path;

pub const DEFAULT_BACKUP_PROVIDER: DriveStorageProviderKind = DriveStorageProviderKind::TencentCos;

pub const BACKUP_PROVIDER_ENV: &str = "SDKWORK_DRIVE_BACKUP_PROVIDER";
pub const BACKUP_BUCKET_ENV: &str = "SDKWORK_DRIVE_BACKUP_BUCKET";
pub const BACKUP_ENDPOINT_ENV: &str = "SDKWORK_DRIVE_BACKUP_ENDPOINT";
pub const BACKUP_REGION_ENV: &str = "SDKWORK_DRIVE_BACKUP_REGION";
pub const BACKUP_PREFIX_ENV: &str = "SDKWORK_DRIVE_BACKUP_PREFIX";
pub const BACKUP_ACCESS_KEY_ID_ENV: &str = "SDKWORK_DRIVE_BACKUP_ACCESS_KEY_ID";
pub const BACKUP_SECRET_ACCESS_KEY_ENV: &str = "SDKWORK_DRIVE_BACKUP_SECRET_ACCESS_KEY";
pub const BACKUP_SESSION_TOKEN_ENV: &str = "SDKWORK_DRIVE_BACKUP_SESSION_TOKEN";
pub const BACKUP_FORCE_PATH_STYLE_ENV: &str = "SDKWORK_DRIVE_BACKUP_FORCE_PATH_STYLE";
pub const BACKUP_STRICT_TLS_ENV: &str = "SDKWORK_DRIVE_BACKUP_STRICT_TLS";

pub const DEFAULT_BACKUP_DESTINATION_ENV: &str = "SDKWORK_DRIVE_BACKUP_DESTINATION";

#[derive(Clone)]
pub struct ObjectStorageBackupConfig {
    provider_kind: DriveStorageProviderKind,
    endpoint: Option<String>,
    region: Option<String>,
    bucket: String,
    prefix: Option<String>,
    access_key_id: String,
    secret_access_key: String,
    session_token: Option<String>,
    force_path_style: Option<bool>,
    strict_tls: Option<bool>,
}

impl fmt::Debug for ObjectStorageBackupConfig {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("ObjectStorageBackupConfig")
            .field("provider_kind", &self.provider_kind)
            .field("endpoint", &self.endpoint)
            .field("region", &self.region())
            .field("bucket", &self.bucket)
            .field("prefix", &self.prefix)
            .field("access_key_id", &"<redacted>")
            .field("secret_access_key", &"<redacted>")
            .field(
                "session_token",
                &self.session_token.as_ref().map(|_| "<redacted>"),
            )
            .field("force_path_style", &self.force_path_style())
            .field("strict_tls", &self.strict_tls)
            .finish()
    }
}

impl ObjectStorageBackupConfig {
    #[must_use]
    pub fn new(provider_kind: DriveStorageProviderKind, bucket: impl Into<String>) -> Self {
        Self {
            provider_kind,
            endpoint: None,
            region: None,
            bucket: bucket.into(),
            prefix: None,
            access_key_id: String::new(),
            secret_access_key: String::new(),
            session_token: None,
            force_path_style: None,
            strict_tls: None,
        }
    }

    /// Build a backup configuration from the `SDKWORK_DRIVE_BACKUP_*` variables.
    ///
    /// The provider defaults to Tencent Cloud COS. Bucket and access key
    /// credentials are required; every other value falls back to the provider's
    /// endpoint/region defaults.
    pub fn from_env() -> Result<Self, BackupError> {
        Self::from_env_with(|key| std::env::var(key).ok())
    }

    /// Environment lookup variant used by tests and embedding callers.
    pub fn from_env_with<F>(mut lookup: F) -> Result<Self, BackupError>
    where
        F: FnMut(&str) -> Option<String>,
    {
        let provider_kind = match read_env(&mut lookup, BACKUP_PROVIDER_ENV) {
            Some(raw) => DriveStorageProviderKind::try_from_str(&raw).ok_or_else(|| {
                BackupError::invalid_config(format!(
                    "unsupported backup provider {raw:?} in {BACKUP_PROVIDER_ENV}"
                ))
            })?,
            None => DEFAULT_BACKUP_PROVIDER,
        };
        if provider_kind == DriveStorageProviderKind::LocalFilesystem {
            return Err(BackupError::invalid_config(
                "local_filesystem is not an object storage backup source; choose an S3-compatible provider such as tencent_cos",
            ));
        }

        let bucket = read_required_env(&mut lookup, BACKUP_BUCKET_ENV)?;
        let mut config = Self::new(provider_kind, bucket);
        if let Some(value) = read_env(&mut lookup, BACKUP_ENDPOINT_ENV) {
            config = config.with_endpoint(value);
        }
        if let Some(value) = read_env(&mut lookup, BACKUP_REGION_ENV) {
            config = config.with_region(value);
        }
        if let Some(value) = read_env(&mut lookup, BACKUP_PREFIX_ENV) {
            config = config.with_prefix(value);
        }
        if let Some(value) = read_env(&mut lookup, BACKUP_FORCE_PATH_STYLE_ENV) {
            config =
                config.with_force_path_style(parse_bool_env(BACKUP_FORCE_PATH_STYLE_ENV, &value)?);
        }
        if let Some(value) = read_env(&mut lookup, BACKUP_STRICT_TLS_ENV) {
            config = config.with_strict_tls(parse_bool_env(BACKUP_STRICT_TLS_ENV, &value)?);
        }

        let access_key_id = read_required_env(&mut lookup, BACKUP_ACCESS_KEY_ID_ENV)?;
        let secret_access_key = read_required_env(&mut lookup, BACKUP_SECRET_ACCESS_KEY_ENV)?;
        let session_token = read_env(&mut lookup, BACKUP_SESSION_TOKEN_ENV);
        config = config
            .with_credentials(access_key_id, secret_access_key)
            .with_session_token(session_token);
        config.validate()?;
        Ok(config)
    }

    #[must_use]
    pub fn with_endpoint(mut self, endpoint: impl Into<String>) -> Self {
        self.endpoint = Some(endpoint.into());
        self
    }

    #[must_use]
    pub fn with_region(mut self, region: impl Into<String>) -> Self {
        self.region = Some(region.into());
        self
    }

    #[must_use]
    pub fn with_prefix(mut self, prefix: impl Into<String>) -> Self {
        let prefix = prefix.into();
        self.prefix = if prefix.trim().is_empty() {
            None
        } else {
            Some(prefix)
        };
        self
    }

    #[must_use]
    pub fn with_credentials(
        mut self,
        access_key_id: impl Into<String>,
        secret_access_key: impl Into<String>,
    ) -> Self {
        self.access_key_id = access_key_id.into();
        self.secret_access_key = secret_access_key.into();
        self
    }

    #[must_use]
    pub fn with_session_token(mut self, session_token: Option<String>) -> Self {
        self.session_token = session_token
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty());
        self
    }

    #[must_use]
    pub fn with_force_path_style(mut self, force_path_style: bool) -> Self {
        self.force_path_style = Some(force_path_style);
        self
    }

    #[must_use]
    pub fn with_strict_tls(mut self, strict_tls: bool) -> Self {
        self.strict_tls = Some(strict_tls);
        self
    }

    #[must_use]
    pub fn provider_kind(&self) -> &DriveStorageProviderKind {
        &self.provider_kind
    }

    #[must_use]
    pub fn endpoint(&self) -> Option<&str> {
        self.endpoint.as_deref()
    }

    #[must_use]
    pub fn region(&self) -> &str {
        self.region
            .as_deref()
            .unwrap_or_else(|| default_region_for(&self.provider_kind))
    }

    #[must_use]
    pub fn bucket(&self) -> &str {
        &self.bucket
    }

    #[must_use]
    pub fn prefix(&self) -> Option<&str> {
        self.prefix.as_deref()
    }

    #[must_use]
    pub fn force_path_style(&self) -> bool {
        self.force_path_style
            .unwrap_or_else(|| self.provider_kind.default_force_path_style())
    }

    /// Resolve the configured endpoint, deriving the vendor's regional host for
    /// Tencent COS and Aliyun OSS when no explicit endpoint was supplied.
    pub fn resolved_endpoint(&self) -> Result<String, BackupError> {
        if let Some(endpoint) = self.endpoint.as_deref() {
            return Ok(endpoint.to_string());
        }
        let region = self.region();
        derive_endpoint(&self.provider_kind, region).ok_or_else(|| {
            BackupError::invalid_config(format!(
                "endpoint is required for provider {}; set {BACKUP_ENDPOINT_ENV}",
                self.provider_kind.as_str()
            ))
        })
    }

    pub fn validate(&self) -> Result<(), BackupError> {
        self.to_s3_store_config().map(|_| ())
    }

    #[must_use]
    pub fn backup_request(&self, destination_dir: impl AsRef<Path>) -> ObjectStorageBackupRequest {
        let request = ObjectStorageBackupRequest::new(self.bucket.clone(), destination_dir);
        match self.prefix.as_deref() {
            Some(prefix) => request.with_prefix(prefix),
            None => request,
        }
    }

    pub(crate) fn to_s3_store_config(&self) -> Result<S3StoreConfig, BackupError> {
        if self.provider_kind == DriveStorageProviderKind::LocalFilesystem {
            return Err(BackupError::invalid_config(
                "local_filesystem is not an S3-compatible object storage provider",
            ));
        }
        validate_s3_bucket_name(&self.bucket, "bucket")
            .map_err(|error| BackupError::invalid_config(error.to_string()))?;
        normalize_prefix(self.prefix.as_deref())?;
        let region = self.region().trim();
        validate_s3_region_token(region, "region")
            .map_err(|error| BackupError::invalid_config(error.to_string()))?;
        let endpoint = self.resolved_endpoint()?;
        let strict_tls = self
            .strict_tls
            .unwrap_or_else(|| !endpoint.to_ascii_lowercase().starts_with("http://"));
        let credentials = DriveStorageCredentialSnapshot {
            access_key_id: self.access_key_id.clone(),
            secret_access_key: self.secret_access_key.clone(),
            session_token: self.session_token.clone(),
        };
        S3StoreConfig::from_provider_parts_with_credentials(
            self.provider_kind.as_str(),
            &endpoint,
            Some(region),
            &self.bucket,
            self.force_path_style(),
            credentials,
            Some(strict_tls),
        )
        .map_err(|error| BackupError::invalid_config(error.to_string()))
    }
}

fn default_region_for(provider_kind: &DriveStorageProviderKind) -> &'static str {
    match provider_kind {
        DriveStorageProviderKind::TencentCos => "ap-guangzhou",
        DriveStorageProviderKind::TencentCloudInternational => "ap-singapore",
        DriveStorageProviderKind::AliyunOss => "cn-hangzhou",
        DriveStorageProviderKind::AlibabaCloudInternational => "ap-southeast-1",
        _ => provider_kind.default_region(),
    }
}

fn derive_endpoint(provider_kind: &DriveStorageProviderKind, region: &str) -> Option<String> {
    match provider_kind {
        DriveStorageProviderKind::TencentCos
        | DriveStorageProviderKind::TencentCloudInternational => {
            Some(format!("https://cos.{region}.myqcloud.com"))
        }
        DriveStorageProviderKind::AliyunOss
        | DriveStorageProviderKind::AlibabaCloudInternational => {
            Some(format!("https://oss-{region}.aliyuncs.com"))
        }
        _ => None,
    }
}

fn read_env<F>(lookup: &mut F, key: &str) -> Option<String>
where
    F: FnMut(&str) -> Option<String>,
{
    lookup(key)
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

fn read_required_env<F>(lookup: &mut F, key: &str) -> Result<String, BackupError>
where
    F: FnMut(&str) -> Option<String>,
{
    read_env(lookup, key).ok_or_else(|| {
        BackupError::invalid_config(format!("missing required environment variable {key}"))
    })
}

fn parse_bool_env(key: &str, raw: &str) -> Result<bool, BackupError> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "1" | "true" | "yes" | "on" => Ok(true),
        "0" | "false" | "no" | "off" => Ok(false),
        _ => Err(BackupError::invalid_config(format!(
            "{key} must be a boolean (true/false, 1/0, yes/no, on/off)"
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn env_config(entries: &[(&str, &str)]) -> Result<ObjectStorageBackupConfig, BackupError> {
        let values: HashMap<String, String> = entries
            .iter()
            .map(|(key, value)| ((*key).to_string(), (*value).to_string()))
            .collect();
        ObjectStorageBackupConfig::from_env_with(|key| values.get(key).cloned())
    }

    fn credentials() -> [(&'static str, &'static str); 2] {
        [
            (BACKUP_ACCESS_KEY_ID_ENV, "test-access-key"),
            (BACKUP_SECRET_ACCESS_KEY_ENV, "test-secret-key"),
        ]
    }

    #[test]
    fn default_provider_is_tencent_cos_with_its_regional_endpoint() {
        assert_eq!(
            DEFAULT_BACKUP_PROVIDER,
            DriveStorageProviderKind::TencentCos
        );
        let mut entries = vec![(BACKUP_BUCKET_ENV, "backup-bucket-123")];
        entries.extend(credentials());
        let config = env_config(&entries).expect("default COS config should build");
        assert_eq!(
            config.provider_kind(),
            &DriveStorageProviderKind::TencentCos
        );
        assert_eq!(config.region(), "ap-guangzhou");
        assert_eq!(
            config.resolved_endpoint().unwrap(),
            "https://cos.ap-guangzhou.myqcloud.com"
        );
        assert_eq!(config.bucket(), "backup-bucket-123");
    }

    #[test]
    fn environment_supports_other_providers_and_explicit_bucket() {
        let config = env_config(&[
            (BACKUP_PROVIDER_ENV, "aliyun_oss"),
            (BACKUP_BUCKET_ENV, "aliyun-backup-bucket"),
            (BACKUP_REGION_ENV, "cn-shanghai"),
            credentials()[0],
            credentials()[1],
        ])
        .expect("Aliyun OSS config should build");
        assert_eq!(config.provider_kind(), &DriveStorageProviderKind::AliyunOss);
        assert_eq!(config.bucket(), "aliyun-backup-bucket");
        assert_eq!(
            config.resolved_endpoint().unwrap(),
            "https://oss-cn-shanghai.aliyuncs.com"
        );

        let aws = env_config(&[
            (BACKUP_PROVIDER_ENV, "aws_s3"),
            (BACKUP_BUCKET_ENV, "aws-backup-bucket"),
            (BACKUP_ENDPOINT_ENV, "https://s3.us-east-1.amazonaws.com"),
            (BACKUP_FORCE_PATH_STYLE_ENV, "false"),
            credentials()[0],
            credentials()[1],
        ])
        .expect("AWS S3 config should build");
        assert_eq!(aws.provider_kind(), &DriveStorageProviderKind::S3Compatible);
        assert!(!aws.force_path_style());
    }

    #[test]
    fn environment_requires_bucket_and_credentials_and_rejects_local_provider() {
        let missing_bucket = env_config(&credentials()).expect_err("bucket is required");
        assert!(missing_bucket.to_string().contains(BACKUP_BUCKET_ENV));

        let missing_credentials = env_config(&[(BACKUP_BUCKET_ENV, "backup-bucket-123")])
            .expect_err("credentials are required");
        assert!(missing_credentials
            .to_string()
            .contains(BACKUP_ACCESS_KEY_ID_ENV));

        let local = env_config(&[
            (BACKUP_PROVIDER_ENV, "local_filesystem"),
            (BACKUP_BUCKET_ENV, "backup-bucket-123"),
            credentials()[0],
            credentials()[1],
        ])
        .expect_err("local filesystem is not an object storage source");
        assert!(local.to_string().contains("local_filesystem"));
    }

    #[test]
    fn debug_output_redacts_cloud_credentials() {
        let mut entries = vec![(BACKUP_BUCKET_ENV, "backup-bucket-123")];
        entries.extend(credentials());
        let config = env_config(&entries).unwrap();
        let debug = format!("{config:?}");
        assert!(!debug.contains("test-access-key"));
        assert!(!debug.contains("test-secret-key"));
        assert!(debug.contains("<redacted>"));
    }

    #[test]
    fn config_validation_rejects_bad_bucket_and_http_with_strict_tls() {
        let bad_bucket =
            ObjectStorageBackupConfig::new(DriveStorageProviderKind::TencentCos, "Bad_Bucket")
                .with_credentials("key", "secret");
        assert!(matches!(
            bad_bucket.validate(),
            Err(BackupError::InvalidConfiguration(_))
        ));

        let http_strict = ObjectStorageBackupConfig::new(
            DriveStorageProviderKind::TencentCos,
            "backup-bucket-123",
        )
        .with_endpoint("http://127.0.0.1:9000")
        .with_force_path_style(true)
        .with_strict_tls(true)
        .with_credentials("key", "secret");
        assert!(matches!(
            http_strict.validate(),
            Err(BackupError::InvalidConfiguration(_))
        ));
    }
}
