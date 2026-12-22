# sdkwork-drive-storage-backup

Domain: drive
Capability: storage-backup
Package type: rust-crate
Status: standard

This crate backs up an S3-compatible object storage bucket into a local directory. The default provider is Tencent Cloud COS (`tencent_cos`); other Drive provider kinds such as `aliyun_oss`, `aws_s3`/`s3_compatible`, `minio`, `cloudflare_r2`, and `wasabi` are supported by setting the provider and endpoint. Credentials and endpoints come from typed configuration or the `SDKWORK_DRIVE_BACKUP_*` environment variables. Secrets are never printed by `Debug`.

The machine-readable component contract is `specs/component.spec.json`; canonical standards are under `../../../sdkwork-specs/`.

## Public API

- `ObjectStorageBackupConfig` — provider, bucket, prefix, endpoint, region, credentials, path-style, and TLS settings.
- `ObjectStorageBackup` — builds the S3 client from the configuration and backs up the configured bucket or an explicitly named bucket.
- `backup_object_storage` — backups through an injected `DriveObjectStore`, used by tests and embedding callers.
- `ObjectStorageBackupRequest` — bucket, prefix, destination directory, and range chunk size.
- `BackupResult`, `BackupManifest`, `BackupObjectRecord` — completion summary and local manifest model.
- `BackupError` — typed configuration, object-store, upstream-response, integrity, and local I/O failures.

## Configuration

`ObjectStorageBackupConfig::from_env()` reads:

| Variable | Required | Meaning |
| --- | --- | --- |
| `SDKWORK_DRIVE_BACKUP_PROVIDER` | No | Drive provider kind; defaults to `tencent_cos`. `cos`, `oss`, `aws_s3`, `s3_compatible`, `minio`, `wasabi`, and other catalog keys/aliases are accepted. |
| `SDKWORK_DRIVE_BACKUP_BUCKET` | Yes | Source bucket. A request can override it with `with_bucket` or `ObjectStorageBackup::backup_bucket`. |
| `SDKWORK_DRIVE_BACKUP_PREFIX` | No | Optional object key prefix, for example `tenant-a/`. |
| `SDKWORK_DRIVE_BACKUP_ENDPOINT` | Provider-dependent | Required for providers without a derived endpoint. Tencent COS and Aliyun OSS derive their regional endpoint from the region when omitted. |
| `SDKWORK_DRIVE_BACKUP_REGION` | No | Region; Tencent COS defaults to `ap-guangzhou`, Aliyun OSS to `cn-hangzhou`, others use the provider default. |
| `SDKWORK_DRIVE_BACKUP_ACCESS_KEY_ID` | Yes | Cloud access key / SecretId. |
| `SDKWORK_DRIVE_BACKUP_SECRET_ACCESS_KEY` | Yes | Cloud secret key / SecretKey. |
| `SDKWORK_DRIVE_BACKUP_SESSION_TOKEN` | No | Optional temporary-credential session token. |
| `SDKWORK_DRIVE_BACKUP_FORCE_PATH_STYLE` | No | Boolean; defaults to the provider's catalog default. Use `true` for local/mock endpoints. |
| `SDKWORK_DRIVE_BACKUP_STRICT_TLS` | No | Boolean; defaults to `true` for HTTPS endpoints and `false` for HTTP endpoints. |
| `SDKWORK_DRIVE_BACKUP_DESTINATION` | Example/test only | Local destination directory used by the example binary and live test. |

The bucket and credentials are never logged. For Tencent COS the usual region is `ap-guangzhou`, `ap-shanghai`, or `ap-beijing`; use the bucket's own region.

## Local Backup Layout

```text
<destination>/
  backup-manifest.json
  objects/
    <bucket>/
      <object key, one directory level per '/'>
```

Object keys are preserved in the manifest. Unsafe path characters are percent-encoded per segment so an object key cannot escape `objects/<bucket>`; empty segments, `.`/`..`, Windows device names, and trailing dots are encoded. Object bodies are written through temporary files and atomically renamed. Each manifest record stores the original key, local path, size, ETag, content type, user metadata, last-modified time, and SHA-256 of the downloaded bytes.

The backup is additive: files from an older run are not deleted. `backup-manifest.json` is the authoritative complete object list for the latest successful run. It is written atomically after every object succeeds and removed at the start of a run, so an interrupted run leaves no stale manifest claiming completion.

## Run A Backup

```powershell
$env:SDKWORK_DRIVE_BACKUP_BUCKET = "my-bucket-1250000000"
$env:SDKWORK_DRIVE_BACKUP_REGION = "ap-guangzhou"
$env:SDKWORK_DRIVE_BACKUP_ACCESS_KEY_ID = "<SecretId>"
$env:SDKWORK_DRIVE_BACKUP_SECRET_ACCESS_KEY = "<SecretKey>"
$env:SDKWORK_DRIVE_BACKUP_DESTINATION = "./drive-backups/cos"

cargo run -p sdkwork-drive-storage-backup --example backup_object_storage
```

To use another provider, also set `SDKWORK_DRIVE_BACKUP_PROVIDER` (for example `aliyun_oss`) and, when needed, `SDKWORK_DRIVE_BACKUP_ENDPOINT`.

## Verification

```powershell
cargo test -p sdkwork-drive-storage-backup
```

The normal suite uses an in-memory object store and a local mock S3 server; it needs no cloud account. The ignored live test performs a real backup using the same environment variables plus `SDKWORK_DRIVE_BACKUP_DESTINATION`:

```powershell
cargo test -p sdkwork-drive-storage-backup --test live_object_storage_backup -- --ignored --nocapture
```
