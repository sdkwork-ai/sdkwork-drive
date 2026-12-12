use sdkwork_drive_config::TenantQuotaPolicy;

use crate::domain::quota::{
    DriveAppStorageSummary, DriveQuotaSummary, DriveSpaceStorageSummary, DriveTenantQuotaPolicy,
};
use crate::ports::quota_store::DriveQuotaStore;
use crate::DriveServiceError;

#[derive(Debug, Clone)]
pub struct GetTenantQuotaSummaryCommand {
    pub tenant_id: String,
}

#[derive(Debug, Clone)]
pub struct GetAppStorageSummaryCommand {
    pub tenant_id: String,
    pub app_id: String,
    pub app_resource_type: String,
    pub app_resource_id: String,
}

#[derive(Debug, Clone)]
pub struct GetSpaceStorageSummaryCommand {
    pub tenant_id: String,
    pub space_id: String,
}

#[derive(Debug, Clone)]
pub struct UpsertTenantQuotaPolicyCommand {
    pub tenant_id: String,
    pub max_bytes: Option<i64>,
    pub operator_id: String,
}

#[derive(Debug, Clone)]
pub struct ClearTenantQuotaPolicyCommand {
    pub tenant_id: String,
}

#[derive(Debug, Clone)]
pub struct DriveQuotaService<S>
where
    S: DriveQuotaStore,
{
    store: S,
}

impl<S> DriveQuotaService<S>
where
    S: DriveQuotaStore,
{
    pub fn new(store: S) -> Self {
        Self { store }
    }

    pub async fn get_tenant_quota_summary(
        &self,
        command: GetTenantQuotaSummaryCommand,
    ) -> Result<DriveQuotaSummary, DriveServiceError> {
        if command.tenant_id.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "tenant_id is required".to_string(),
            ));
        }
        self.store
            .summarize_tenant_quota(command.tenant_id.trim())
            .await
    }

    /// Resident storage of one application plane (e.g. a Deploy deployment
    /// application's package/website spaces). Requires the full binding key:
    /// a bare `app_id` would silently sum unrelated planes of a multi-plane
    /// caller.
    pub async fn get_app_storage_summary(
        &self,
        command: GetAppStorageSummaryCommand,
    ) -> Result<DriveAppStorageSummary, DriveServiceError> {
        let tenant_id = required(&command.tenant_id, "tenant_id")?;
        let app_id = required(&command.app_id, "app_id")?;
        let app_resource_type = required(&command.app_resource_type, "app_resource_type")?;
        let app_resource_id = required(&command.app_resource_id, "app_resource_id")?;
        self.store
            .summarize_app_storage(tenant_id, app_id, app_resource_type, app_resource_id)
            .await
    }

    pub async fn get_space_storage_summary(
        &self,
        command: GetSpaceStorageSummaryCommand,
    ) -> Result<DriveSpaceStorageSummary, DriveServiceError> {
        let tenant_id = required(&command.tenant_id, "tenant_id")?;
        let space_id = required(&command.space_id, "space_id")?;
        self.store
            .summarize_space_storage(tenant_id, space_id)
            .await
    }

    pub async fn resolve_effective_max_bytes(
        &self,
        tenant_id: &str,
    ) -> Result<Option<i64>, DriveServiceError> {
        if tenant_id.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "tenant_id is required".to_string(),
            ));
        }
        if let Some(policy) = self.store.get_tenant_quota_policy(tenant_id.trim()).await? {
            return Ok(policy.max_bytes);
        }
        Ok(TenantQuotaPolicy::from_env().max_bytes)
    }

    pub async fn upsert_tenant_quota_policy(
        &self,
        command: UpsertTenantQuotaPolicyCommand,
    ) -> Result<DriveTenantQuotaPolicy, DriveServiceError> {
        if command.tenant_id.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "tenant_id is required".to_string(),
            ));
        }
        if command.operator_id.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "operator_id is required".to_string(),
            ));
        }
        self.store
            .upsert_tenant_quota_policy(
                command.tenant_id.trim(),
                command.max_bytes,
                command.operator_id.trim(),
            )
            .await
    }

    pub async fn clear_tenant_quota_policy(
        &self,
        command: ClearTenantQuotaPolicyCommand,
    ) -> Result<(), DriveServiceError> {
        if command.tenant_id.trim().is_empty() {
            return Err(DriveServiceError::Validation(
                "tenant_id is required".to_string(),
            ));
        }
        self.store
            .clear_tenant_quota_policy(command.tenant_id.trim())
            .await
    }
}

fn required<'a>(value: &'a str, field: &str) -> Result<&'a str, DriveServiceError> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Err(DriveServiceError::Validation(format!(
            "{field} is required"
        )));
    }
    Ok(trimmed)
}

#[cfg(test)]
mod tests {
    use async_trait::async_trait;

    use super::*;
    use crate::ports::quota_store::DriveQuotaStore;

    #[derive(Debug, Default)]
    struct RecordingStore;

    #[async_trait]
    impl DriveQuotaStore for RecordingStore {
        async fn summarize_tenant_quota(
            &self,
            _tenant_id: &str,
        ) -> Result<DriveQuotaSummary, DriveServiceError> {
            unreachable!()
        }

        async fn summarize_app_storage(
            &self,
            tenant_id: &str,
            app_id: &str,
            app_resource_type: &str,
            app_resource_id: &str,
        ) -> Result<DriveAppStorageSummary, DriveServiceError> {
            Ok(DriveAppStorageSummary {
                tenant_id: tenant_id.to_owned(),
                app_id: app_id.to_owned(),
                app_resource_type: app_resource_type.to_owned(),
                app_resource_id: app_resource_id.to_owned(),
                total_bytes: 4096,
                object_count: 3,
                file_count: 2,
            })
        }

        async fn summarize_space_storage(
            &self,
            tenant_id: &str,
            space_id: &str,
        ) -> Result<DriveSpaceStorageSummary, DriveServiceError> {
            Ok(DriveSpaceStorageSummary {
                tenant_id: tenant_id.to_owned(),
                space_id: space_id.to_owned(),
                total_bytes: 1024,
                object_count: 1,
                file_count: 1,
            })
        }

        async fn get_tenant_quota_policy(
            &self,
            _tenant_id: &str,
        ) -> Result<Option<DriveTenantQuotaPolicy>, DriveServiceError> {
            unreachable!()
        }

        async fn upsert_tenant_quota_policy(
            &self,
            _tenant_id: &str,
            _max_bytes: Option<i64>,
            _updated_by: &str,
        ) -> Result<DriveTenantQuotaPolicy, DriveServiceError> {
            unreachable!()
        }

        async fn clear_tenant_quota_policy(
            &self,
            _tenant_id: &str,
        ) -> Result<(), DriveServiceError> {
            unreachable!()
        }
    }

    fn service() -> DriveQuotaService<RecordingStore> {
        DriveQuotaService::new(RecordingStore::default())
    }

    #[tokio::test]
    async fn app_storage_summary_trims_and_delegates() {
        let summary = service()
            .get_app_storage_summary(GetAppStorageSummaryCommand {
                tenant_id: " tenant-1 ".to_owned(),
                app_id: " deploy-app-uuid ".to_owned(),
                app_resource_type: " deploy_package ".to_owned(),
                app_resource_id: " res-1 ".to_owned(),
            })
            .await
            .expect("app storage summary");
        assert_eq!(summary.tenant_id, "tenant-1");
        assert_eq!(summary.app_id, "deploy-app-uuid");
        assert_eq!(summary.total_bytes, 4096);
        assert_eq!(summary.file_count, 2);
    }

    #[tokio::test]
    async fn app_storage_summary_requires_the_full_binding_key() {
        let error = service()
            .get_app_storage_summary(GetAppStorageSummaryCommand {
                tenant_id: "tenant-1".to_owned(),
                app_id: "deploy-app-uuid".to_owned(),
                app_resource_type: " ".to_owned(),
                app_resource_id: "res-1".to_owned(),
            })
            .await
            .expect_err("blank resource type must be refused");
        assert!(
            matches!(error, DriveServiceError::Validation(_)),
            "expected validation error, got {error:?}"
        );
    }

    #[tokio::test]
    async fn space_storage_summary_requires_space_id() {
        let error = service()
            .get_space_storage_summary(GetSpaceStorageSummaryCommand {
                tenant_id: "tenant-1".to_owned(),
                space_id: "".to_owned(),
            })
            .await
            .expect_err("blank space id must be refused");
        assert!(matches!(error, DriveServiceError::Validation(_)));
    }
}
