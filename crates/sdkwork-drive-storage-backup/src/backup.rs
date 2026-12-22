use crate::layout::{MANIFEST_FILE_NAME, TEMP_DIRECTORY};
use crate::manifest::{BackupManifest, BackupResult, BACKUP_MANIFEST_SCHEMA_VERSION};
use crate::object_download::download_object_to_local;
use crate::request::ObjectStorageBackupRequest;
use crate::BackupError;
use sdkwork_drive_storage_contract::{DriveObjectStore, ListObjectsRequest};
use std::collections::BTreeSet;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

const LIST_PAGE_SIZE: u16 = 1000;

/// Download every object selected by `request` into `request.destination_dir`.
///
/// The bucket is listed recursively with bounded pages. Each object is read
/// with bounded ranges and written through a temporary file, then recorded in
/// `backup-manifest.json`. A pre-existing manifest is removed before work starts
/// so an interrupted run cannot leave an old manifest claiming the new files are
/// complete.
pub async fn backup_object_storage(
    store: &dyn DriveObjectStore,
    request: &ObjectStorageBackupRequest,
) -> Result<BackupResult, BackupError> {
    let prefix = request.validate()?;
    let bucket = request.bucket().to_string();
    let destination_dir = request.destination_dir().to_path_buf();
    tokio::fs::create_dir_all(&destination_dir)
        .await
        .map_err(|error| BackupError::local_io(&destination_dir, error))?;
    let temp_dir = destination_dir.join(TEMP_DIRECTORY);
    tokio::fs::create_dir_all(&temp_dir)
        .await
        .map_err(|error| BackupError::local_io(&temp_dir, error))?;

    let manifest_path = destination_dir.join(MANIFEST_FILE_NAME);
    remove_existing_manifest(&manifest_path).await?;

    let mut objects = Vec::new();
    let mut total_bytes = 0_u64;
    let mut continuation_token = None;
    let mut seen_tokens = BTreeSet::new();
    let mut seen_keys = BTreeSet::new();

    loop {
        let page = store
            .list_objects(ListObjectsRequest {
                bucket: bucket.clone(),
                prefix: prefix.clone(),
                delimiter: None,
                continuation_token: continuation_token.clone(),
                max_keys: LIST_PAGE_SIZE,
            })
            .await?;

        for item in page.items {
            if !seen_keys.insert(item.object_key.clone()) {
                return Err(BackupError::InvalidUpstreamResponse(format!(
                    "object storage listed duplicate key {:?}",
                    item.object_key
                )));
            }
            let record = download_object_to_local(
                store,
                &bucket,
                &item,
                &destination_dir,
                &temp_dir,
                request.chunk_size_bytes(),
            )
            .await?;
            total_bytes = total_bytes.saturating_add(record.size_bytes);
            objects.push(record);
        }

        if !page.is_truncated {
            break;
        }
        let Some(next_token) = page
            .next_continuation_token
            .map(|token| token.trim().to_string())
            .filter(|token| !token.is_empty())
        else {
            return Err(BackupError::InvalidUpstreamResponse(
                "truncated list response did not include next_continuation_token".to_string(),
            ));
        };
        if !seen_tokens.insert(next_token.clone()) {
            return Err(BackupError::InvalidUpstreamResponse(
                "object storage repeated a pagination token; refusing an infinite listing loop"
                    .to_string(),
            ));
        }
        continuation_token = Some(next_token);
    }

    objects.sort_by(|left, right| left.key.cmp(&right.key));
    let manifest = BackupManifest {
        schema_version: BACKUP_MANIFEST_SCHEMA_VERSION,
        provider: store.provider_kind().as_str().to_string(),
        bucket,
        prefix,
        created_at_epoch_ms: now_epoch_ms(),
        object_count: objects.len() as u64,
        total_bytes,
        objects,
    };
    write_manifest_atomic(&manifest, &manifest_path, &temp_dir).await?;
    let _ = tokio::fs::remove_dir(&temp_dir).await;
    Ok(BackupResult {
        manifest,
        manifest_path,
        destination_dir,
    })
}

async fn remove_existing_manifest(manifest_path: &Path) -> Result<(), BackupError> {
    match tokio::fs::remove_file(manifest_path).await {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(BackupError::local_io(manifest_path, error)),
    }
}

async fn write_manifest_atomic(
    manifest: &BackupManifest,
    manifest_path: &Path,
    temp_dir: &Path,
) -> Result<(), BackupError> {
    let mut bytes = serde_json::to_vec_pretty(manifest)?;
    bytes.push(b'\n');
    let temp_path = temp_dir.join(format!("{}.manifest.part", Uuid::new_v4()));
    let write_result = async {
        tokio::fs::write(&temp_path, &bytes)
            .await
            .map_err(|error| BackupError::local_io(&temp_path, error))?;
        tokio::fs::rename(&temp_path, manifest_path)
            .await
            .map_err(|error| BackupError::local_io(manifest_path, error))
    }
    .await;
    if write_result.is_err() {
        let _ = tokio::fs::remove_file(&temp_path).await;
    }
    write_result
}

fn now_epoch_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or(0)
}
