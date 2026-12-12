use async_trait::async_trait;

use crate::domain::quota::{
    DriveAppStorageSummary, DriveQuotaSummary, DriveSpaceStorageSummary, DriveTenantQuotaPolicy,
};
use crate::DriveServiceError;

#[async_trait]
pub trait DriveQuotaStore: Send + Sync {
    async fn summarize_tenant_quota(
        &self,
        tenant_id: &str,
    ) -> Result<DriveQuotaSummary, DriveServiceError>;

    /// Resident storage of one application plane (app-bound spaces), with the
    /// same active-object semantics as `summarize_tenant_quota`.
    async fn summarize_app_storage(
        &self,
        tenant_id: &str,
        app_id: &str,
        app_resource_type: &str,
        app_resource_id: &str,
    ) -> Result<DriveAppStorageSummary, DriveServiceError>;

    /// Resident storage of one space, same semantics.
    async fn summarize_space_storage(
        &self,
        tenant_id: &str,
        space_id: &str,
    ) -> Result<DriveSpaceStorageSummary, DriveServiceError>;

    async fn get_tenant_quota_policy(
        &self,
        tenant_id: &str,
    ) -> Result<Option<DriveTenantQuotaPolicy>, DriveServiceError>;

    async fn upsert_tenant_quota_policy(
        &self,
        tenant_id: &str,
        max_bytes: Option<i64>,
        updated_by: &str,
    ) -> Result<DriveTenantQuotaPolicy, DriveServiceError>;

    async fn clear_tenant_quota_policy(&self, tenant_id: &str) -> Result<(), DriveServiceError>;
}
