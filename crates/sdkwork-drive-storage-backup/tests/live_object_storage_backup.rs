use sdkwork_drive_storage_backup::{
    ObjectStorageBackup, ObjectStorageBackupConfig, DEFAULT_BACKUP_DESTINATION_ENV,
};

#[tokio::test]
#[ignore = "requires real object storage credentials; set SDKWORK_DRIVE_BACKUP_* and SDKWORK_DRIVE_BACKUP_DESTINATION"]
async fn backups_configured_cloud_bucket_into_local_directory() {
    let destination = std::env::var(DEFAULT_BACKUP_DESTINATION_ENV)
        .expect("SDKWORK_DRIVE_BACKUP_DESTINATION must point at a local backup directory");
    let config = ObjectStorageBackupConfig::from_env()
        .expect("backup configuration from environment should be valid");
    let expected_provider = config.provider_kind().as_str().to_string();
    let expected_bucket = config.bucket().to_string();
    let backup = ObjectStorageBackup::new(config).expect("backup service should build");
    let result = backup
        .backup(&destination)
        .await
        .expect("cloud bucket backup should complete");

    assert_eq!(result.manifest.provider, expected_provider);
    assert_eq!(result.manifest.bucket, expected_bucket);
    assert!(result.manifest_path.is_file());
    for record in &result.manifest.objects {
        let local_path = result.destination_dir.join(&record.local_path);
        assert!(
            local_path.is_file(),
            "manifest object {} is missing at {}",
            record.key,
            local_path.display()
        );
        let metadata = std::fs::metadata(&local_path).expect("backed-up file should be readable");
        assert_eq!(metadata.len(), record.size_bytes);
    }
    println!(
        "backed up {} objects ({} bytes) from {} bucket {} to {}",
        result.manifest.object_count,
        result.manifest.total_bytes,
        result.manifest.provider,
        result.manifest.bucket,
        result.destination_dir.display()
    );
}
