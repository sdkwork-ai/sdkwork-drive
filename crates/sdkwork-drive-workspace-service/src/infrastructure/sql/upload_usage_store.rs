use async_trait::async_trait;
use sqlx::PgPool;
use sqlx::Row;

use crate::domain::upload_usage::{DriveUploadRecord, DriveUploadUsageSummary};
use crate::ports::upload_usage_store::DriveUploadUsageStore;
use crate::DriveServiceError;

#[derive(Debug, Clone)]
pub struct SqlUploadUsageStore {
    pool: PgPool,
}

impl SqlUploadUsageStore {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

#[async_trait]
impl DriveUploadUsageStore for SqlUploadUsageStore {
    async fn summarize_user_uploads(
        &self,
        tenant_id: &str,
        user_id: &str,
    ) -> Result<DriveUploadUsageSummary, DriveServiceError> {
        let row = sqlx::query(
            "SELECT
                CAST(COALESCE(SUM(i.content_length), 0) AS BIGINT) AS used_bytes,
                CAST(COUNT(1) AS BIGINT) AS upload_count
             FROM dr_drive_upload_item i
             JOIN dr_drive_node n
               ON n.tenant_id = i.tenant_id AND n.id = i.node_id
             WHERE i.tenant_id=$1
               AND i.user_id=$2
               AND i.status='completed'
               AND n.lifecycle_status='active'",
        )
        .bind(tenant_id)
        .bind(user_id)
        .fetch_one(&self.pool)
        .await
        .map_err(|error| {
            DriveServiceError::Internal(format!(
                "summarize dr_drive_upload_item usage failed: {error}"
            ))
        })?;

        Ok(DriveUploadUsageSummary {
            used_bytes: row.get("used_bytes"),
            upload_count: row.get("upload_count"),
        })
    }

    async fn list_user_uploads(
        &self,
        tenant_id: &str,
        user_id: &str,
        limit: i64,
        offset: i64,
    ) -> Result<Vec<DriveUploadRecord>, DriveServiceError> {
        let rows = sqlx::query(
            "SELECT
                i.id,
                i.original_file_name,
                i.content_type,
                i.content_length,
                i.status,
                i.space_id,
                i.node_id,
                i.app_resource_type,
                i.scene,
                CAST((EXTRACT(EPOCH FROM i.created_at) * 1000) AS BIGINT) AS created_at_epoch_ms
             FROM dr_drive_upload_item i
             WHERE i.tenant_id=$1
               AND i.user_id=$2
               AND i.status IN ('completed', 'failed', 'cancelled', 'expired')
             ORDER BY i.created_at DESC, i.id DESC
             LIMIT $3 OFFSET $4",
        )
        .bind(tenant_id)
        .bind(user_id)
        .bind(limit)
        .bind(offset)
        .fetch_all(&self.pool)
        .await
        .map_err(|error| {
            DriveServiceError::Internal(format!(
                "list dr_drive_upload_item history failed: {error}"
            ))
        })?;

        Ok(rows
            .iter()
            .map(|row| DriveUploadRecord {
                id: row.get("id"),
                file_name: row.get("original_file_name"),
                content_type: row.get("content_type"),
                content_length: row.get("content_length"),
                status: row.get("status"),
                space_id: row.get("space_id"),
                node_id: row.get("node_id"),
                app_resource_type: row.get("app_resource_type"),
                scene: row.get("scene"),
                created_at_epoch_ms: row.get("created_at_epoch_ms"),
            })
            .collect())
    }
}
