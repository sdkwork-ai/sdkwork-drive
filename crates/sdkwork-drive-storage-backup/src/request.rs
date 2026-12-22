use crate::BackupError;
use sdkwork_drive_storage_contract::validate_s3_bucket_name;
use std::path::{Path, PathBuf};

/// Default range size used when downloading one object.
pub const DEFAULT_BACKUP_CHUNK_SIZE_BYTES: u64 = 8 * 1024 * 1024;

/// Upper bound for one range read, keeping backup memory use bounded.
pub const MAX_BACKUP_CHUNK_SIZE_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ObjectStorageBackupRequest {
    bucket: String,
    prefix: Option<String>,
    destination_dir: PathBuf,
    chunk_size_bytes: u64,
}

impl ObjectStorageBackupRequest {
    #[must_use]
    pub fn new(bucket: impl Into<String>, destination_dir: impl AsRef<Path>) -> Self {
        Self {
            bucket: bucket.into(),
            prefix: None,
            destination_dir: destination_dir.as_ref().to_path_buf(),
            chunk_size_bytes: DEFAULT_BACKUP_CHUNK_SIZE_BYTES,
        }
    }

    #[must_use]
    pub fn with_bucket(mut self, bucket: impl Into<String>) -> Self {
        self.bucket = bucket.into();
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
    pub fn with_chunk_size_bytes(mut self, chunk_size_bytes: u64) -> Self {
        self.chunk_size_bytes = chunk_size_bytes;
        self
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
    pub fn destination_dir(&self) -> &Path {
        &self.destination_dir
    }

    #[must_use]
    pub fn chunk_size_bytes(&self) -> u64 {
        self.chunk_size_bytes
    }

    pub(crate) fn validate(&self) -> Result<Option<String>, BackupError> {
        validate_s3_bucket_name(&self.bucket, "bucket")
            .map_err(|error| BackupError::invalid_config(error.to_string()))?;
        let prefix = normalize_prefix(self.prefix.as_deref())?;
        if self.destination_dir.as_os_str().is_empty() {
            return Err(BackupError::invalid_config(
                "destination_dir must not be empty",
            ));
        }
        if self.chunk_size_bytes == 0 || self.chunk_size_bytes > MAX_BACKUP_CHUNK_SIZE_BYTES {
            return Err(BackupError::invalid_config(format!(
                "chunk_size_bytes must be between 1 and {MAX_BACKUP_CHUNK_SIZE_BYTES}"
            )));
        }
        Ok(prefix)
    }
}

pub(crate) fn normalize_prefix(raw: Option<&str>) -> Result<Option<String>, BackupError> {
    let Some(raw) = raw else {
        return Ok(None);
    };
    if raw.trim().is_empty() {
        return Ok(None);
    }
    if raw != raw.trim() {
        return Err(BackupError::invalid_config("prefix must be trimmed"));
    }
    if raw.starts_with('/') {
        return Err(BackupError::invalid_config(
            "prefix must not start with slash",
        ));
    }
    if raw.len() > 1024 {
        return Err(BackupError::invalid_config(
            "prefix must be at most 1024 UTF-8 bytes",
        ));
    }
    if raw.as_bytes().contains(&0) {
        return Err(BackupError::invalid_config(
            "prefix must not contain NUL bytes",
        ));
    }
    let path_prefix = raw.strip_suffix('/').unwrap_or(raw);
    for segment in path_prefix.split('/') {
        if segment.is_empty() || segment == "." || segment == ".." {
            return Err(BackupError::invalid_config(
                "prefix must not contain empty or period-only path segments",
            ));
        }
    }
    Ok(Some(raw.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prefix_normalization_rejects_traversal_and_leading_slashes() {
        for prefix in ["/docs", "docs/../secret", "docs//nested", "docs/./nested"] {
            assert!(
                normalize_prefix(Some(prefix)).is_err(),
                "prefix {prefix:?} must be rejected"
            );
        }
        assert_eq!(
            normalize_prefix(Some("docs/")).unwrap(),
            Some("docs/".into())
        );
        assert_eq!(normalize_prefix(Some("   ")).unwrap(), None);
        assert_eq!(normalize_prefix(None).unwrap(), None);
    }

    #[test]
    fn request_validation_rejects_invalid_bucket_and_chunk_sizes() {
        let valid = ObjectStorageBackupRequest::new("bucket-123", "backup");
        assert!(valid.validate().is_ok());

        let bad_bucket = ObjectStorageBackupRequest::new("Bad_Bucket", "backup");
        assert!(matches!(
            bad_bucket.validate(),
            Err(BackupError::InvalidConfiguration(_))
        ));

        let zero_chunk =
            ObjectStorageBackupRequest::new("bucket-123", "backup").with_chunk_size_bytes(0);
        assert!(matches!(
            zero_chunk.validate(),
            Err(BackupError::InvalidConfiguration(_))
        ));

        let oversized_chunk = ObjectStorageBackupRequest::new("bucket-123", "backup")
            .with_chunk_size_bytes(MAX_BACKUP_CHUNK_SIZE_BYTES + 1);
        assert!(matches!(
            oversized_chunk.validate(),
            Err(BackupError::InvalidConfiguration(_))
        ));
    }
}
