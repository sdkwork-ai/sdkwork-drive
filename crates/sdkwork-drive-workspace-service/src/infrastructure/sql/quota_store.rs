use async_trait::async_trait;
use sqlx::PgPool;
use sqlx::Row;

use crate::domain::quota::{
    DriveAppStorageSummary, DriveQuotaSummary, DriveSpaceStorageSummary, DriveTenantQuotaPolicy,
};
use crate::ports::quota_store::DriveQuotaStore;
use crate::DriveServiceError;

#[derive(Debug, Clone)]
pub struct SqlQuotaStore {
    pool: PgPool,
}

impl SqlQuotaStore {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

#[async_trait]
impl DriveQuotaStore for SqlQuotaStore {
    async fn summarize_tenant_quota(
        &self,
        tenant_id: &str,
    ) -> Result<DriveQuotaSummary, DriveServiceError> {
        let row = sqlx::query(
            "SELECT
                CAST(COALESCE(SUM(content_length), 0) AS BIGINT) AS total_bytes,
                CAST(COUNT(1) AS BIGINT) AS object_count
             FROM dr_drive_storage_object
             WHERE tenant_id=$1
               AND lifecycle_status='active'",
        )
        .bind(tenant_id)
        .fetch_one(&self.pool)
        .await
        .map_err(|error| {
            DriveServiceError::Internal(format!(
                "summarize dr_drive_storage_object quota failed: {error}"
            ))
        })?;

        Ok(DriveQuotaSummary {
            tenant_id: tenant_id.to_string(),
            total_bytes: row.get("total_bytes"),
            object_count: row.get("object_count"),
        })
    }

    async fn summarize_app_storage(
        &self,
        tenant_id: &str,
        app_id: &str,
        app_resource_type: &str,
        app_resource_id: &str,
    ) -> Result<DriveAppStorageSummary, DriveServiceError> {
        // Same active-object semantics as summarize_tenant_quota (the tenant
        // total is the sum over every space), restricted to the spaces bound
        // to this application plane. node_type='file' matches the head-content
        // shape: only file nodes can hold objects.
        let row = sqlx::query(
            "SELECT
                CAST(COALESCE(SUM(o.content_length), 0) AS BIGINT) AS total_bytes,
                CAST(COUNT(1) AS BIGINT) AS object_count,
                CAST(COUNT(DISTINCT o.node_id) AS BIGINT) AS file_count
             FROM dr_drive_space_app_upload_profile p
             JOIN dr_drive_node n
               ON n.tenant_id = p.tenant_id
              AND n.space_id = p.space_id
              AND n.lifecycle_status = 'active'
              AND n.node_type = 'file'
             JOIN dr_drive_storage_object o
               ON o.tenant_id = n.tenant_id
              AND o.node_id = n.id
              AND o.lifecycle_status = 'active'
             WHERE p.tenant_id = $1
               AND p.app_id = $2
               AND p.app_resource_type = $3
               AND p.app_resource_id = $4",
        )
        .bind(tenant_id)
        .bind(app_id)
        .bind(app_resource_type)
        .bind(app_resource_id)
        .fetch_one(&self.pool)
        .await
        .map_err(|error| {
            DriveServiceError::Internal(format!(
                "summarize dr_drive_storage_object app storage failed: {error}"
            ))
        })?;

        Ok(DriveAppStorageSummary {
            tenant_id: tenant_id.to_string(),
            app_id: app_id.to_string(),
            app_resource_type: app_resource_type.to_string(),
            app_resource_id: app_resource_id.to_string(),
            total_bytes: row.get("total_bytes"),
            object_count: row.get("object_count"),
            file_count: row.get("file_count"),
        })
    }

    async fn summarize_space_storage(
        &self,
        tenant_id: &str,
        space_id: &str,
    ) -> Result<DriveSpaceStorageSummary, DriveServiceError> {
        let row = sqlx::query(
            "SELECT
                CAST(COALESCE(SUM(o.content_length), 0) AS BIGINT) AS total_bytes,
                CAST(COUNT(1) AS BIGINT) AS object_count,
                CAST(COUNT(DISTINCT o.node_id) AS BIGINT) AS file_count
             FROM dr_drive_node n
             JOIN dr_drive_storage_object o
               ON o.tenant_id = n.tenant_id
              AND o.node_id = n.id
              AND o.lifecycle_status = 'active'
             WHERE n.tenant_id = $1
               AND n.space_id = $2
               AND n.lifecycle_status = 'active'
               AND n.node_type = 'file'",
        )
        .bind(tenant_id)
        .bind(space_id)
        .fetch_one(&self.pool)
        .await
        .map_err(|error| {
            DriveServiceError::Internal(format!(
                "summarize dr_drive_storage_object space storage failed: {error}"
            ))
        })?;

        Ok(DriveSpaceStorageSummary {
            tenant_id: tenant_id.to_string(),
            space_id: space_id.to_string(),
            total_bytes: row.get("total_bytes"),
            object_count: row.get("object_count"),
            file_count: row.get("file_count"),
        })
    }

    async fn get_tenant_quota_policy(
        &self,
        tenant_id: &str,
    ) -> Result<Option<DriveTenantQuotaPolicy>, DriveServiceError> {
        let row = sqlx::query(
            "SELECT tenant_id, max_bytes
             FROM dr_drive_tenant_quota
             WHERE tenant_id=$1",
        )
        .bind(tenant_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(|error| {
            DriveServiceError::Internal(format!("load dr_drive_tenant_quota failed: {error}"))
        })?;

        Ok(row.map(|row| DriveTenantQuotaPolicy {
            tenant_id: row.get("tenant_id"),
            max_bytes: row.get("max_bytes"),
        }))
    }

    async fn upsert_tenant_quota_policy(
        &self,
        tenant_id: &str,
        max_bytes: Option<i64>,
        updated_by: &str,
    ) -> Result<DriveTenantQuotaPolicy, DriveServiceError> {
        if let Some(max_bytes) = max_bytes {
            if max_bytes <= 0 {
                return Err(DriveServiceError::Validation(
                    "max_bytes must be greater than 0 when set".to_string(),
                ));
            }
        }

        sqlx::query(
            "INSERT INTO dr_drive_tenant_quota (
                tenant_id, max_bytes, updated_by, updated_at, version
             ) VALUES ($1, $2, $3, CURRENT_TIMESTAMP, 1)
             ON CONFLICT (tenant_id) DO UPDATE SET
                max_bytes=EXCLUDED.max_bytes,
                updated_by=EXCLUDED.updated_by,
                updated_at=CURRENT_TIMESTAMP,
                version=dr_drive_tenant_quota.version + 1",
        )
        .bind(tenant_id)
        .bind(max_bytes)
        .bind(updated_by)
        .execute(&self.pool)
        .await
        .map_err(|error| {
            DriveServiceError::Internal(format!("upsert dr_drive_tenant_quota failed: {error}"))
        })?;

        Ok(DriveTenantQuotaPolicy {
            tenant_id: tenant_id.to_string(),
            max_bytes,
        })
    }

    async fn clear_tenant_quota_policy(&self, tenant_id: &str) -> Result<(), DriveServiceError> {
        sqlx::query("DELETE FROM dr_drive_tenant_quota WHERE tenant_id=$1")
            .bind(tenant_id)
            .execute(&self.pool)
            .await
            .map_err(|error| {
                DriveServiceError::Internal(format!("delete dr_drive_tenant_quota failed: {error}"))
            })?;
        Ok(())
    }
}
