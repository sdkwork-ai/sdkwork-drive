use sdkwork_drive_storage_backup::{
    ObjectStorageBackup, ObjectStorageBackupConfig, DEFAULT_BACKUP_DESTINATION_ENV,
};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let destination = std::env::var(DEFAULT_BACKUP_DESTINATION_ENV).map_err(|_| {
        std::io::Error::new(
            std::io::ErrorKind::NotFound,
            format!("missing required environment variable {DEFAULT_BACKUP_DESTINATION_ENV}"),
        )
    })?;
    let config = ObjectStorageBackupConfig::from_env()?;
    let provider = config.provider_kind().as_str().to_string();
    let bucket = config.bucket().to_string();
    let backup = ObjectStorageBackup::new(config)?;
    let result = backup.backup(&destination).await?;
    println!(
        "backed up {} objects ({} bytes) from {} bucket {} to {} (manifest: {})",
        result.manifest.object_count,
        result.manifest.total_bytes,
        provider,
        bucket,
        result.destination_dir.display(),
        result.manifest_path.display()
    );
    Ok(())
}
