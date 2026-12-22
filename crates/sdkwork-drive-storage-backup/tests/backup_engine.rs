use async_trait::async_trait;
use sdkwork_drive_storage_backup::{
    backup_object_storage, BackupError, ObjectStorageBackupRequest,
};
use sdkwork_drive_storage_contract::*;
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::Mutex;
use tempfile::tempdir;

#[derive(Clone)]
struct FakeObject {
    body: Vec<u8>,
    content_type: Option<String>,
    metadata: BTreeMap<String, String>,
    etag: Option<String>,
    checksum_sha256_hex: Option<String>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum ListMode {
    Normal,
    TruncatedWithoutToken,
    RepeatToken,
}

struct FakeStore {
    provider: DriveStorageProviderKind,
    buckets: BTreeMap<String, BTreeMap<String, FakeObject>>,
    page_size: usize,
    list_mode: ListMode,
    list_calls: Mutex<Vec<Option<String>>>,
    range_calls: Mutex<Vec<(String, u64, u64)>>,
}

impl FakeStore {
    fn new(provider: DriveStorageProviderKind) -> Self {
        Self {
            provider,
            buckets: BTreeMap::new(),
            page_size: 2,
            list_mode: ListMode::Normal,
            list_calls: Mutex::new(Vec::new()),
            range_calls: Mutex::new(Vec::new()),
        }
    }

    fn put(&mut self, bucket: &str, key: &str, body: &[u8], content_type: Option<&str>) {
        self.put_with_checksum(bucket, key, body, content_type, None);
    }

    fn put_with_checksum(
        &mut self,
        bucket: &str,
        key: &str,
        body: &[u8],
        content_type: Option<&str>,
        checksum_sha256_hex: Option<String>,
    ) {
        let object = FakeObject {
            body: body.to_vec(),
            content_type: content_type.map(ToString::to_string),
            metadata: BTreeMap::from([("test-key".to_string(), "test-value".to_string())]),
            etag: Some(format!("\"etag-{}\"", body.len())),
            checksum_sha256_hex,
        };
        self.buckets
            .entry(bucket.to_string())
            .or_default()
            .insert(key.to_string(), object);
    }

    fn list_call_count(&self) -> usize {
        self.list_calls
            .lock()
            .expect("list call mutex should not be poisoned")
            .len()
    }
}

fn unsupported<T>() -> Result<T, DriveObjectStoreError> {
    Err(DriveObjectStoreError::new(
        DriveObjectStoreErrorKind::NotSupported,
        "not used by backup tests",
    ))
}

struct FakeChunkStream {
    body: Option<Vec<u8>>,
}

#[async_trait]
impl DriveObjectChunkStream for FakeChunkStream {
    async fn next_chunk(&mut self) -> Result<Option<Vec<u8>>, DriveObjectStoreError> {
        Ok(self.body.take())
    }
}

#[async_trait]
impl DriveObjectStore for FakeStore {
    fn provider_kind(&self) -> DriveStorageProviderKind {
        self.provider.clone()
    }

    fn capabilities(&self) -> DriveStorageProviderCapabilities {
        DriveStorageProviderCapabilities::default_s3_compatible()
    }

    async fn put_object(
        &self,
        _request: PutObjectRequest,
    ) -> Result<PutObjectResponse, DriveObjectStoreError> {
        unsupported()
    }

    async fn head_object(
        &self,
        request: HeadObjectRequest,
    ) -> Result<HeadObjectResponse, DriveObjectStoreError> {
        let object = self
            .buckets
            .get(&request.locator.bucket)
            .and_then(|bucket| bucket.get(&request.locator.object_key))
            .ok_or_else(|| {
                DriveObjectStoreError::new(DriveObjectStoreErrorKind::NotFound, "object not found")
            })?;
        Ok(HeadObjectResponse {
            locator: request.locator,
            content_length: object.body.len() as u64,
            content_type: object.content_type.clone(),
            etag: object.etag.clone(),
            version_id: None,
            checksum_sha256_hex: object.checksum_sha256_hex.clone(),
            metadata: object.metadata.clone(),
        })
    }

    async fn delete_object(
        &self,
        _request: DeleteObjectRequest,
    ) -> Result<DeleteObjectResponse, DriveObjectStoreError> {
        unsupported()
    }

    async fn head_bucket(
        &self,
        _request: HeadBucketRequest,
    ) -> Result<HeadBucketResponse, DriveObjectStoreError> {
        unsupported()
    }

    async fn list_buckets(
        &self,
        _request: ListBucketsRequest,
    ) -> Result<ListBucketsResponse, DriveObjectStoreError> {
        unsupported()
    }

    async fn create_bucket(
        &self,
        _request: CreateBucketRequest,
    ) -> Result<CreateBucketResponse, DriveObjectStoreError> {
        unsupported()
    }

    async fn delete_bucket(
        &self,
        _request: DeleteBucketRequest,
    ) -> Result<DeleteBucketResponse, DriveObjectStoreError> {
        unsupported()
    }

    async fn list_objects(
        &self,
        request: ListObjectsRequest,
    ) -> Result<ListObjectsResponse, DriveObjectStoreError> {
        let token = request.continuation_token.clone();
        self.list_calls
            .lock()
            .expect("list call mutex should not be poisoned")
            .push(token.clone());

        if self.list_mode == ListMode::TruncatedWithoutToken {
            return Ok(ListObjectsResponse {
                bucket: request.bucket,
                prefix: request.prefix,
                items: Vec::new(),
                prefixes: Vec::new(),
                next_continuation_token: None,
                is_truncated: true,
            });
        }
        if self.list_mode == ListMode::RepeatToken {
            return Ok(ListObjectsResponse {
                bucket: request.bucket,
                prefix: request.prefix,
                items: Vec::new(),
                prefixes: Vec::new(),
                next_continuation_token: Some("stuck".to_string()),
                is_truncated: true,
            });
        }

        let bucket = self.buckets.get(&request.bucket).ok_or_else(|| {
            DriveObjectStoreError::new(DriveObjectStoreErrorKind::NotFound, "bucket not found")
        })?;
        let prefix = request.prefix.unwrap_or_default();
        let keys: Vec<&String> = bucket
            .keys()
            .filter(|key| key.starts_with(&prefix))
            .collect();
        let start = token
            .as_deref()
            .and_then(|value| value.parse::<usize>().ok())
            .unwrap_or(0)
            .min(keys.len());
        let end = (start + self.page_size.max(1)).min(keys.len());
        let items = keys[start..end]
            .iter()
            .map(|key| {
                let object = &bucket[*key];
                ListedObject {
                    object_key: (*key).clone(),
                    content_length: object.body.len() as u64,
                    etag: object.etag.clone(),
                    storage_class: Some("STANDARD".to_string()),
                    last_modified_epoch_ms: Some(1_700_000_000_000),
                }
            })
            .collect();
        let is_truncated = end < keys.len();
        Ok(ListObjectsResponse {
            bucket: request.bucket,
            prefix: Some(prefix),
            items,
            prefixes: Vec::new(),
            next_continuation_token: is_truncated.then(|| end.to_string()),
            is_truncated,
        })
    }

    async fn copy_object(
        &self,
        _request: CopyObjectRequest,
    ) -> Result<CopyObjectResponse, DriveObjectStoreError> {
        unsupported()
    }

    async fn create_multipart_upload(
        &self,
        _request: CreateMultipartUploadRequest,
    ) -> Result<CreateMultipartUploadResponse, DriveObjectStoreError> {
        unsupported()
    }

    async fn presign_upload_part(
        &self,
        _request: PresignUploadPartRequest,
    ) -> Result<PresignedUploadPartResponse, DriveObjectStoreError> {
        unsupported()
    }

    async fn complete_multipart_upload(
        &self,
        _request: CompleteMultipartUploadRequest,
    ) -> Result<CompleteMultipartUploadResponse, DriveObjectStoreError> {
        unsupported()
    }

    async fn abort_multipart_upload(
        &self,
        _request: AbortMultipartUploadRequest,
    ) -> Result<(), DriveObjectStoreError> {
        unsupported()
    }

    async fn presign_download(
        &self,
        _request: PresignDownloadRequest,
    ) -> Result<PresignedDownloadResponse, DriveObjectStoreError> {
        unsupported()
    }

    async fn read_object_range(
        &self,
        request: ReadObjectRangeRequest,
    ) -> Result<(ReadObjectRangeResponse, Box<dyn DriveObjectChunkStream>), DriveObjectStoreError>
    {
        self.range_calls
            .lock()
            .expect("range call mutex should not be poisoned")
            .push((
                request.locator.object_key.clone(),
                request.range.start_inclusive,
                request.range.end_inclusive,
            ));
        let object = self
            .buckets
            .get(&request.locator.bucket)
            .and_then(|bucket| bucket.get(&request.locator.object_key))
            .ok_or_else(|| {
                DriveObjectStoreError::new(DriveObjectStoreErrorKind::NotFound, "object not found")
            })?;
        let start = request.range.start_inclusive as usize;
        let end = request.range.end_inclusive as usize;
        if start > end || end >= object.body.len() {
            return Err(DriveObjectStoreError::new(
                DriveObjectStoreErrorKind::InvalidRequest,
                "invalid range",
            ));
        }
        let bytes = object.body[start..=end].to_vec();
        let length = bytes.len() as u64;
        Ok((
            ReadObjectRangeResponse {
                locator: request.locator,
                content_type: object.content_type.clone(),
                etag: object.etag.clone(),
                content_length: length,
            },
            Box::new(FakeChunkStream { body: Some(bytes) }),
        ))
    }
}

fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    let digest = hasher.finalize();
    let mut encoded = String::with_capacity(digest.len() * 2);
    for byte in digest.as_slice() {
        encoded.push_str(&format!("{byte:02x}"));
    }
    encoded
}

fn read_file(path: &Path) -> Vec<u8> {
    std::fs::read(path).unwrap_or_else(|error| panic!("read {} failed: {error}", path.display()))
}

#[tokio::test]
async fn backups_selected_bucket_and_prefix_across_pages() {
    let mut store = FakeStore::new(DriveStorageProviderKind::TencentCos);
    store.page_size = 2;
    store.put("source-bucket", "docs/a.txt", b"alpha", Some("text/plain"));
    store.put(
        "source-bucket",
        "docs/b.bin",
        &[0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
        Some("application/octet-stream"),
    );
    store.put("source-bucket", "docs/c.txt", b"", None);
    store.put("source-bucket", "outside.txt", b"skip", None);
    store.put("other-bucket", "other.txt", b"other", None);

    let temp = tempdir().expect("temp directory should exist");
    let first_destination = temp.path().join("first");
    let first_request = ObjectStorageBackupRequest::new("source-bucket", &first_destination)
        .with_prefix("docs/")
        .with_chunk_size_bytes(4);
    let first = backup_object_storage(&store, &first_request)
        .await
        .expect("backup should complete");

    assert_eq!(first.manifest.schema_version, 1);
    assert_eq!(first.manifest.provider, "tencent_cos");
    assert_eq!(first.manifest.bucket, "source-bucket");
    assert_eq!(first.manifest.prefix.as_deref(), Some("docs/"));
    assert_eq!(first.manifest.object_count, 3);
    assert_eq!(first.manifest.total_bytes, 15);
    assert_eq!(
        first
            .manifest
            .objects
            .iter()
            .map(|record| record.key.as_str())
            .collect::<Vec<_>>(),
        vec!["docs/a.txt", "docs/b.bin", "docs/c.txt"]
    );
    assert_eq!(
        read_file(&first_destination.join("objects/source-bucket/docs/a.txt")),
        b"alpha"
    );
    assert_eq!(
        read_file(&first_destination.join("objects/source-bucket/docs/b.bin")),
        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    );
    assert_eq!(
        read_file(&first_destination.join("objects/source-bucket/docs/c.txt")),
        b""
    );
    assert!(!first_destination
        .join("objects/source-bucket/outside.txt")
        .exists());
    assert!(first.manifest_path.is_file());

    let records: BTreeMap<&str, &sdkwork_drive_storage_backup::BackupObjectRecord> = first
        .manifest
        .objects
        .iter()
        .map(|record| (record.key.as_str(), record))
        .collect();
    assert_eq!(
        records["docs/a.txt"].checksum_sha256_hex,
        sha256_hex(b"alpha")
    );
    assert_eq!(records["docs/b.bin"].size_bytes, 10);
    assert_eq!(
        records["docs/a.txt"].content_type.as_deref(),
        Some("text/plain")
    );
    assert_eq!(
        records["docs/a.txt"]
            .metadata
            .get("test-key")
            .map(String::as_str),
        Some("test-value")
    );
    assert!(records["docs/c.txt"].checksum_sha256_hex == sha256_hex(b""));

    assert!(store.list_call_count() >= 2);
    let list_calls = store
        .list_calls
        .lock()
        .expect("list call mutex should not be poisoned")
        .clone();
    assert_eq!(list_calls[0], None);
    assert_eq!(list_calls[1], Some("2".to_string()));
    let range_calls = store
        .range_calls
        .lock()
        .expect("range call mutex should not be poisoned")
        .clone();
    assert!(range_calls.contains(&("docs/b.bin".to_string(), 0, 3)));
    assert!(range_calls.contains(&("docs/b.bin".to_string(), 4, 7)));
    assert!(range_calls.contains(&("docs/b.bin".to_string(), 8, 9)));

    let second_destination = temp.path().join("second");
    let second_request = ObjectStorageBackupRequest::new("other-bucket", &second_destination);
    let second = backup_object_storage(&store, &second_request)
        .await
        .expect("bucket override backup should complete");
    assert_eq!(second.manifest.bucket, "other-bucket");
    assert_eq!(second.manifest.prefix, None);
    assert_eq!(second.manifest.object_count, 1);
    assert_eq!(
        read_file(&second_destination.join("objects/other-bucket/other.txt")),
        b"other"
    );
}

#[tokio::test]
async fn tricky_object_keys_stay_inside_the_bucket_directory() {
    let keys = [
        "../escape.txt",
        "/absolute.txt",
        "a//b.txt",
        "a/./b.txt",
        "a/../b.txt",
        "folder/file name.txt",
        "folder/%2e%2e/x",
        "CON",
        "con.txt",
        "trailing.",
        "unicode/文件.txt",
        "trailing/",
        "a/b",
        "a%2Fb",
    ];
    let mut store = FakeStore::new(DriveStorageProviderKind::TencentCos);
    for (index, key) in keys.iter().enumerate() {
        store.put("path-bucket", key, format!("body-{index}").as_bytes(), None);
    }

    let temp = tempdir().expect("temp directory should exist");
    let destination = temp.path().join("backup");
    let request =
        ObjectStorageBackupRequest::new("path-bucket", &destination).with_chunk_size_bytes(3);
    let result = backup_object_storage(&store, &request)
        .await
        .expect("tricky keys should back up");

    assert_eq!(result.manifest.object_count as usize, keys.len());
    let canonical_destination = destination
        .canonicalize()
        .expect("destination should canonicalize");
    let mut local_paths = BTreeSet::new();
    for record in &result.manifest.objects {
        assert!(
            local_paths.insert(record.local_path.clone()),
            "duplicate local path {}",
            record.local_path
        );
        assert!(record.local_path.starts_with("objects/path-bucket/"));
        let local = destination.join(&record.local_path);
        let canonical_local = local.canonicalize().expect("local object should exist");
        assert!(canonical_local.starts_with(&canonical_destination));
        assert_eq!(
            read_file(&local),
            format!(
                "body-{}",
                keys.iter().position(|key| *key == record.key).unwrap()
            )
            .as_bytes()
        );
    }
    assert!(!destination.join("escape.txt").exists());
    assert!(!temp.path().join("escape.txt").exists());
    let by_key: BTreeMap<&str, &str> = result
        .manifest
        .objects
        .iter()
        .map(|record| (record.key.as_str(), record.local_path.as_str()))
        .collect();
    assert_eq!(
        by_key["../escape.txt"],
        "objects/path-bucket/%2E%2E/escape.txt"
    );
    assert_eq!(by_key["CON"], "objects/path-bucket/%43ON");
    assert_eq!(
        by_key["folder/file name.txt"],
        "objects/path-bucket/folder/file%20name.txt"
    );
}

#[tokio::test]
async fn checksum_mismatch_fails_without_publishing_a_partial_file() {
    let mut store = FakeStore::new(DriveStorageProviderKind::TencentCos);
    store.put_with_checksum(
        "bucket-a",
        "bad.txt",
        b"hello world",
        None,
        Some("0".repeat(64)),
    );
    let temp = tempdir().expect("temp directory should exist");
    let destination = temp.path().join("backup");
    let request =
        ObjectStorageBackupRequest::new("bucket-a", &destination).with_chunk_size_bytes(4);
    let error = backup_object_storage(&store, &request)
        .await
        .expect_err("checksum mismatch must fail");
    assert!(matches!(
        &error,
        BackupError::Integrity { key, .. } if key == "bad.txt"
    ));
    assert!(!destination.join("objects/bucket-a/bad.txt").exists());
    assert!(!destination.join("backup-manifest.json").exists());
    let temp_dir = destination.join(".sdkwork-backup-tmp");
    if temp_dir.exists() {
        assert_eq!(
            std::fs::read_dir(&temp_dir)
                .expect("temp dir should be readable")
                .count(),
            0
        );
    }
}

#[tokio::test]
async fn invalid_or_repeating_pagination_is_rejected() {
    let temp = tempdir().expect("temp directory should exist");

    let mut missing_token = FakeStore::new(DriveStorageProviderKind::TencentCos);
    missing_token.put("bucket-a", "a.txt", b"a", None);
    missing_token.list_mode = ListMode::TruncatedWithoutToken;
    let request = ObjectStorageBackupRequest::new("bucket-a", temp.path().join("missing-token"));
    let error = backup_object_storage(&missing_token, &request)
        .await
        .expect_err("truncated list without token must fail");
    assert!(matches!(
        error,
        BackupError::InvalidUpstreamResponse(message) if message.contains("next_continuation_token")
    ));

    let mut repeating_token = FakeStore::new(DriveStorageProviderKind::TencentCos);
    repeating_token.put("bucket-a", "a.txt", b"a", None);
    repeating_token.list_mode = ListMode::RepeatToken;
    let request = ObjectStorageBackupRequest::new("bucket-a", temp.path().join("repeat-token"));
    let error = backup_object_storage(&repeating_token, &request)
        .await
        .expect_err("repeating list token must fail");
    assert!(matches!(
        error,
        BackupError::InvalidUpstreamResponse(message) if message.contains("repeated")
    ));
}

#[tokio::test]
async fn a_failed_rerun_removes_the_previous_manifest() {
    let mut store = FakeStore::new(DriveStorageProviderKind::TencentCos);
    store.put("bucket-a", "a.txt", b"a", None);
    let temp = tempdir().expect("temp directory should exist");
    let destination = temp.path().join("backup");
    let request = ObjectStorageBackupRequest::new("bucket-a", &destination);
    let first = backup_object_storage(&store, &request)
        .await
        .expect("first backup should complete");
    assert!(first.manifest_path.is_file());

    store.list_mode = ListMode::TruncatedWithoutToken;
    let error = backup_object_storage(&store, &request)
        .await
        .expect_err("second backup should fail");
    assert!(matches!(error, BackupError::InvalidUpstreamResponse(_)));
    assert!(!destination.join("backup-manifest.json").exists());
}
