use async_trait::async_trait;

use crate::domain::upload_usage::{DriveUploadRecord, DriveUploadUsageSummary};
use crate::DriveServiceError;

/// Read model over the uploader's item table, scoped to one user.
#[async_trait]
pub trait DriveUploadUsageStore: Send + Sync {
    /// Sum completed uploads whose node is still active.
    async fn summarize_user_uploads(
        &self,
        tenant_id: &str,
        user_id: &str,
    ) -> Result<DriveUploadUsageSummary, DriveServiceError>;

    /// Recent upload rows for one user, newest first.
    async fn list_user_uploads(
        &self,
        tenant_id: &str,
        user_id: &str,
        limit: i64,
        offset: i64,
    ) -> Result<Vec<DriveUploadRecord>, DriveServiceError>;
}
