use crate::layout::local_object_relative_path;
use crate::manifest::BackupObjectRecord;
use crate::BackupError;
use sdkwork_drive_storage_contract::{
    DriveByteRange, DriveObjectLocator, DriveObjectStore, HeadObjectRequest, ListedObject,
    ReadObjectRangeRequest,
};
use sha2::{Digest, Sha256};
use std::path::Path;
use tokio::io::AsyncWriteExt;
use uuid::Uuid;

pub(crate) async fn download_object_to_local(
    store: &dyn DriveObjectStore,
    bucket: &str,
    item: &ListedObject,
    destination_dir: &Path,
    temp_dir: &Path,
    chunk_size_bytes: u64,
) -> Result<BackupObjectRecord, BackupError> {
    let locator = DriveObjectLocator {
        bucket: bucket.to_string(),
        object_key: item.object_key.clone(),
    };
    let head = store
        .head_object(HeadObjectRequest {
            locator: locator.clone(),
        })
        .await?;
    let local_path = local_object_relative_path(bucket, &item.object_key)?;
    let final_path = destination_dir.join(&local_path);
    ensure_parent_dir(&final_path).await?;

    let temp_path = temp_dir.join(format!("{}.part", Uuid::new_v4()));
    let checksum = match write_object_body(
        store,
        locator,
        &item.object_key,
        head.content_length,
        chunk_size_bytes,
        &temp_path,
    )
    .await
    {
        Ok(checksum) => checksum,
        Err(error) => {
            remove_temp_file(&temp_path).await;
            return Err(error);
        }
    };

    if let Some(expected) = head
        .checksum_sha256_hex
        .as_deref()
        .map(str::trim)
        .filter(|value| is_sha256_hex(value))
    {
        if !checksum.eq_ignore_ascii_case(expected) {
            remove_temp_file(&temp_path).await;
            return Err(BackupError::Integrity {
                key: item.object_key.clone(),
                reason: format!(
                    "upstream SHA-256 {expected} does not match downloaded SHA-256 {checksum}"
                ),
            });
        }
    }

    if let Err(error) = tokio::fs::rename(&temp_path, &final_path).await {
        remove_temp_file(&temp_path).await;
        return Err(BackupError::local_io(&final_path, error));
    }

    Ok(BackupObjectRecord {
        key: item.object_key.clone(),
        local_path,
        size_bytes: head.content_length,
        etag: head.etag.or_else(|| item.etag.clone()),
        last_modified_epoch_ms: item.last_modified_epoch_ms,
        content_type: head.content_type,
        metadata: head.metadata,
        checksum_sha256_hex: checksum,
    })
}

async fn write_object_body(
    store: &dyn DriveObjectStore,
    locator: DriveObjectLocator,
    object_key: &str,
    content_length: u64,
    chunk_size_bytes: u64,
    temp_path: &Path,
) -> Result<String, BackupError> {
    let mut file = tokio::fs::File::create(temp_path)
        .await
        .map_err(|error| BackupError::local_io(temp_path, error))?;
    let mut hasher = Sha256::new();
    let mut downloaded = 0_u64;

    while downloaded < content_length {
        let take = (content_length - downloaded).min(chunk_size_bytes);
        let end_inclusive = downloaded + take - 1;
        let (response, mut stream) = store
            .read_object_range(ReadObjectRangeRequest {
                locator: locator.clone(),
                range: DriveByteRange {
                    start_inclusive: downloaded,
                    end_inclusive,
                },
            })
            .await?;
        if response.content_length != take {
            return Err(BackupError::Integrity {
                key: object_key.to_string(),
                reason: format!(
                    "range {downloaded}-{end_inclusive} returned content_length {}, expected {take}",
                    response.content_length
                ),
            });
        }

        let mut chunk_total = 0_u64;
        while let Some(chunk) = stream.next_chunk().await? {
            let chunk_len = chunk.len() as u64;
            if chunk_total.saturating_add(chunk_len) > take {
                return Err(BackupError::Integrity {
                    key: object_key.to_string(),
                    reason: format!(
                        "range {downloaded}-{end_inclusive} returned more than {take} bytes"
                    ),
                });
            }
            file.write_all(&chunk)
                .await
                .map_err(|error| BackupError::local_io(temp_path, error))?;
            hasher.update(&chunk);
            chunk_total += chunk_len;
        }
        if chunk_total != take {
            return Err(BackupError::Integrity {
                key: object_key.to_string(),
                reason: format!(
                    "range {downloaded}-{end_inclusive} yielded {chunk_total} bytes, expected {take}"
                ),
            });
        }
        downloaded += take;
    }

    file.flush()
        .await
        .map_err(|error| BackupError::local_io(temp_path, error))?;
    file.sync_all()
        .await
        .map_err(|error| BackupError::local_io(temp_path, error))?;
    drop(file);
    Ok(hex_encode(hasher.finalize().as_slice()))
}

async fn ensure_parent_dir(path: &Path) -> Result<(), BackupError> {
    let parent = path.parent().ok_or_else(|| {
        BackupError::invalid_config(format!(
            "local backup path has no parent: {}",
            path.display()
        ))
    })?;
    tokio::fs::create_dir_all(parent)
        .await
        .map_err(|error| BackupError::local_io(parent, error))
}

async fn remove_temp_file(path: &Path) {
    let _ = tokio::fs::remove_file(path).await;
}

fn is_sha256_hex(value: &str) -> bool {
    value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_hexdigit())
}

fn hex_encode(bytes: &[u8]) -> String {
    let mut encoded = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        encoded.push_str(&format!("{byte:02x}"));
    }
    encoded
}
