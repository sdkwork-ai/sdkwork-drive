#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DriveQuotaSummary {
    pub tenant_id: String,
    pub total_bytes: i64,
    pub object_count: i64,
}

/// Resident storage of one caller application plane, summed over the spaces
/// bound to it through `dr_drive_space_app_upload_profile`.
///
/// Object semantics mirror the tenant quota summary exactly (active storage
/// objects only), so per-app figures reconcile upward:
/// `SUM(app figures) + unattributed spaces = tenant total_bytes`.
/// `file_count` counts distinct file nodes holding at least one active object.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DriveAppStorageSummary {
    pub tenant_id: String,
    pub app_id: String,
    pub app_resource_type: String,
    pub app_resource_id: String,
    pub total_bytes: i64,
    pub object_count: i64,
    pub file_count: i64,
}

/// Resident storage of one space, same object semantics as the tenant summary.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DriveSpaceStorageSummary {
    pub tenant_id: String,
    pub space_id: String,
    pub total_bytes: i64,
    pub object_count: i64,
    pub file_count: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DriveTenantQuotaPolicy {
    pub tenant_id: String,
    pub max_bytes: Option<i64>,
}
