use sdkwork_drive_storage_contract::DriveObjectStoreError;
use std::path::Path;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum BackupError {
    #[error("invalid backup configuration: {0}")]
    InvalidConfiguration(String),
    #[error("object storage operation failed: {0}")]
    ObjectStore(#[from] DriveObjectStoreError),
    #[error("object storage returned an invalid response: {0}")]
    InvalidUpstreamResponse(String),
    #[error("object key {key:?} cannot be stored locally: {reason}")]
    InvalidObjectKey { key: String, reason: String },
    #[error("backup integrity check failed for object {key:?}: {reason}")]
    Integrity { key: String, reason: String },
    #[error("local backup I/O failed at {path}: {source}")]
    LocalIo {
        path: String,
        #[source]
        source: std::io::Error,
    },
    #[error("backup manifest serialization failed: {0}")]
    ManifestSerialization(#[from] serde_json::Error),
}

impl BackupError {
    pub(crate) fn local_io(path: &Path, source: std::io::Error) -> Self {
        Self::LocalIo {
            path: path.display().to_string(),
            source,
        }
    }

    pub(crate) fn invalid_config(message: impl Into<String>) -> Self {
        Self::InvalidConfiguration(message.into())
    }
}
