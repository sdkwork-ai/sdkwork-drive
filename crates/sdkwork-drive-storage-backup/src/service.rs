use crate::backup::backup_object_storage;
use crate::config::ObjectStorageBackupConfig;
use crate::manifest::BackupResult;
use crate::request::ObjectStorageBackupRequest;
use crate::BackupError;
use sdkwork_drive_storage_s3::S3DriveObjectStore;
use std::path::Path;

/// Backup service that turns a validated configuration into an S3-compatible
/// client and copies the selected bucket into local storage.
#[derive(Debug, Clone)]
pub struct ObjectStorageBackup {
    config: ObjectStorageBackupConfig,
}

impl ObjectStorageBackup {
    pub fn new(config: ObjectStorageBackupConfig) -> Result<Self, BackupError> {
        config.validate()?;
        Ok(Self { config })
    }

    #[must_use]
    pub fn config(&self) -> &ObjectStorageBackupConfig {
        &self.config
    }

    /// Back up the configured bucket and prefix into `destination_dir`.
    pub async fn backup(
        &self,
        destination_dir: impl AsRef<Path>,
    ) -> Result<BackupResult, BackupError> {
        let request = self.config.backup_request(destination_dir);
        self.backup_with_request(&request).await
    }

    /// Back up another bucket with the same provider account and destination
    /// rules. The bucket override is validated before any object-store call.
    pub async fn backup_bucket(
        &self,
        bucket: impl Into<String>,
        destination_dir: impl AsRef<Path>,
    ) -> Result<BackupResult, BackupError> {
        let request = self
            .config
            .backup_request(destination_dir)
            .with_bucket(bucket);
        self.backup_with_request(&request).await
    }

    /// Back up using a fully specified request (for example with a custom
    /// prefix or chunk size).
    pub async fn backup_with_request(
        &self,
        request: &ObjectStorageBackupRequest,
    ) -> Result<BackupResult, BackupError> {
        let store_config = self.config.to_s3_store_config()?;
        let store = S3DriveObjectStore::new(store_config).await?;
        backup_object_storage(&store, request).await
    }
}
