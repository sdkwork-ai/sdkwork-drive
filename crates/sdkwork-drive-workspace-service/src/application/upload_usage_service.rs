use crate::domain::upload_usage::{DriveUploadRecord, DriveUploadUsageSummary};
use crate::ports::upload_usage_store::DriveUploadUsageStore;
use crate::DriveServiceError;

/// How many history rows one page may request.
pub const MAX_USER_UPLOAD_PAGE_SIZE: i64 = 100;

#[derive(Debug, Clone)]
pub struct GetUserUploadUsageCommand {
    pub tenant_id: String,
    pub user_id: String,
}

#[derive(Debug, Clone)]
pub struct ListUserUploadsCommand {
    pub tenant_id: String,
    pub user_id: String,
    pub limit: i64,
    pub offset: i64,
}

/// Per-user upload usage and history.
pub struct DriveUploadUsageService<S>
where
    S: DriveUploadUsageStore,
{
    store: S,
}

impl<S> DriveUploadUsageService<S>
where
    S: DriveUploadUsageStore,
{
    pub fn new(store: S) -> Self {
        Self { store }
    }

    /// Sum the bytes and uploads one user currently occupies.
    pub async fn get_user_usage(
        &self,
        command: GetUserUploadUsageCommand,
    ) -> Result<DriveUploadUsageSummary, DriveServiceError> {
        let tenant_id = require_identifier(command.tenant_id, "tenant_id")?;
        let user_id = require_identifier(command.user_id, "user_id")?;
        self.store
            .summarize_user_uploads(&tenant_id, &user_id)
            .await
    }

    /// List one user's newest uploads.
    pub async fn list_user_uploads(
        &self,
        command: ListUserUploadsCommand,
    ) -> Result<Vec<DriveUploadRecord>, DriveServiceError> {
        let tenant_id = require_identifier(command.tenant_id, "tenant_id")?;
        let user_id = require_identifier(command.user_id, "user_id")?;
        if command.limit <= 0 || command.limit > MAX_USER_UPLOAD_PAGE_SIZE {
            return Err(DriveServiceError::Validation(format!(
                "limit must be in range [1, {MAX_USER_UPLOAD_PAGE_SIZE}]"
            )));
        }
        if command.offset < 0 {
            return Err(DriveServiceError::Validation(
                "offset must be greater than or equal to 0".to_string(),
            ));
        }
        self.store
            .list_user_uploads(&tenant_id, &user_id, command.limit, command.offset)
            .await
    }
}

fn require_identifier(value: String, field: &str) -> Result<String, DriveServiceError> {
    let trimmed = value.trim().to_string();
    if trimmed.is_empty() {
        return Err(DriveServiceError::Validation(format!(
            "{field} is required"
        )));
    }
    Ok(trimmed)
}

#[cfg(test)]
mod tests {
    use super::*;
    use async_trait::async_trait;
    use std::sync::Mutex;

    #[derive(Default)]
    struct FakeStore {
        summary: DriveUploadUsageSummary,
        records: Vec<DriveUploadRecord>,
        calls: Mutex<Vec<(String, String, i64, i64)>>,
    }

    #[async_trait]
    impl DriveUploadUsageStore for FakeStore {
        async fn summarize_user_uploads(
            &self,
            tenant_id: &str,
            user_id: &str,
        ) -> Result<DriveUploadUsageSummary, DriveServiceError> {
            self.calls.lock().expect("calls lock").push((
                tenant_id.to_string(),
                user_id.to_string(),
                0,
                0,
            ));
            Ok(self.summary.clone())
        }

        async fn list_user_uploads(
            &self,
            tenant_id: &str,
            user_id: &str,
            limit: i64,
            offset: i64,
        ) -> Result<Vec<DriveUploadRecord>, DriveServiceError> {
            self.calls.lock().expect("calls lock").push((
                tenant_id.to_string(),
                user_id.to_string(),
                limit,
                offset,
            ));
            Ok(self.records.clone())
        }
    }

    fn record() -> DriveUploadRecord {
        DriveUploadRecord {
            id: "upload-1".to_string(),
            file_name: "cover.png".to_string(),
            content_type: "image/png".to_string(),
            content_length: 10,
            status: "completed".to_string(),
            space_id: "space-1".to_string(),
            node_id: "node-1".to_string(),
            app_resource_type: "drive.scan_upload".to_string(),
            scene: Some("drive-scan-upload".to_string()),
            created_at_epoch_ms: 1,
        }
    }

    #[tokio::test]
    async fn proxies_usage_and_history_for_the_trimmed_user() {
        let service = DriveUploadUsageService::new(FakeStore {
            summary: DriveUploadUsageSummary {
                used_bytes: 42,
                upload_count: 2,
            },
            records: vec![record()],
            ..Default::default()
        });

        let summary = service
            .get_user_usage(GetUserUploadUsageCommand {
                tenant_id: " tenant-1 ".to_string(),
                user_id: " user-1 ".to_string(),
            })
            .await
            .expect("summary should resolve");
        assert_eq!(summary.used_bytes, 42);

        let records = service
            .list_user_uploads(ListUserUploadsCommand {
                tenant_id: "tenant-1".to_string(),
                user_id: "user-1".to_string(),
                limit: 20,
                offset: 0,
            })
            .await
            .expect("history should resolve");
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].node_id, "node-1");
    }

    #[tokio::test]
    async fn rejects_empty_identities_and_out_of_range_pages() {
        let service = DriveUploadUsageService::new(FakeStore::default());

        let empty_user = service
            .get_user_usage(GetUserUploadUsageCommand {
                tenant_id: "tenant-1".to_string(),
                user_id: "  ".to_string(),
            })
            .await
            .expect_err("empty user must be rejected");
        assert!(matches!(empty_user, DriveServiceError::Validation(_)));

        for (limit, offset) in [(0_i64, 0_i64), (MAX_USER_UPLOAD_PAGE_SIZE + 1, 0), (1, -1)] {
            let error = service
                .list_user_uploads(ListUserUploadsCommand {
                    tenant_id: "tenant-1".to_string(),
                    user_id: "user-1".to_string(),
                    limit,
                    offset,
                })
                .await
                .expect_err("invalid page must be rejected");
            assert!(matches!(error, DriveServiceError::Validation(_)));
        }
    }
}
