use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::PathBuf;

pub const BACKUP_MANIFEST_SCHEMA_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BackupObjectRecord {
    pub key: String,
    pub local_path: String,
    pub size_bytes: u64,
    pub etag: Option<String>,
    pub last_modified_epoch_ms: Option<i64>,
    pub content_type: Option<String>,
    pub metadata: BTreeMap<String, String>,
    pub checksum_sha256_hex: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BackupManifest {
    pub schema_version: u32,
    pub provider: String,
    pub bucket: String,
    pub prefix: Option<String>,
    pub created_at_epoch_ms: i64,
    pub object_count: u64,
    pub total_bytes: u64,
    pub objects: Vec<BackupObjectRecord>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BackupResult {
    pub manifest: BackupManifest,
    pub manifest_path: PathBuf,
    pub destination_dir: PathBuf,
}
