//! Back up objects from an S3-compatible object storage provider to local disk.
//!
//! The backup source is addressed by provider, bucket, and optional prefix. The
//! default provider is Tencent Cloud COS; every S3-compatible provider kind
//! understood by `sdkwork-drive-storage-contract` is accepted when its endpoint
//! is configured. Objects are downloaded in bounded range chunks, written
//! atomically, and recorded in a local JSON manifest with SHA-256 checksums.

mod backup;
mod config;
mod error;
mod layout;
mod manifest;
mod object_download;
mod request;
mod service;

pub use backup::backup_object_storage;
pub use config::{
    ObjectStorageBackupConfig, BACKUP_ACCESS_KEY_ID_ENV, BACKUP_BUCKET_ENV, BACKUP_ENDPOINT_ENV,
    BACKUP_FORCE_PATH_STYLE_ENV, BACKUP_PREFIX_ENV, BACKUP_PROVIDER_ENV, BACKUP_REGION_ENV,
    BACKUP_SECRET_ACCESS_KEY_ENV, BACKUP_SESSION_TOKEN_ENV, BACKUP_STRICT_TLS_ENV,
    DEFAULT_BACKUP_DESTINATION_ENV, DEFAULT_BACKUP_PROVIDER,
};
pub use error::BackupError;
pub use manifest::{
    BackupManifest, BackupObjectRecord, BackupResult, BACKUP_MANIFEST_SCHEMA_VERSION,
};
pub use request::{
    ObjectStorageBackupRequest, DEFAULT_BACKUP_CHUNK_SIZE_BYTES, MAX_BACKUP_CHUNK_SIZE_BYTES,
};
pub use service::ObjectStorageBackup;
