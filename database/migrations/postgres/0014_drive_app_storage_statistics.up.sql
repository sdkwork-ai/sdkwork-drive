-- sdkwork:migration
-- id: 0014_drive_app_storage_statistics
-- engine: postgres
-- module: sdkwork-drive
-- purpose: Support storage statistics by deployment application id.
--
--   Tenant quota summarized dr_drive_storage_object by tenant only, so a
--   deployment application's footprint (its artifact/website/app-upload
--   spaces, bound through dr_drive_space_app_upload_profile) could not be
--   answered without scanning the tenant's whole object catalog. Deploy
--   needs exactly that per-app gauge (REQ-2026-0003 in sdkwork-deployments:
--   app_id carries the deployment application's public uuid,
--   app_resource_type/id name the plane — deploy_package, deploy_website,
--   deploy_app).
--
--   1. Indexes for the aggregation legs:
--      app_upload_profile.space_id -> dr_drive_node.space_id ->
--      dr_drive_storage_object.node_id (active objects only).
--   2. dr_drive_app_storage_daily — the materialized daily gauge the quota
--      recalculation job family fills, so Deploy trend reads never rescan
--      the object catalog; the live port query
--      (summarize_app_storage) stays the fresh-value path and uses the
--      same object semantics as the tenant summary, so app figures
--      reconcile upward to the tenant total.
--
-- reversible: true
-- rollback: down-migration (drops the daily table and the two indexes; no
--   existing table or row is altered)
-- transactional: true
-- lock: ACCESS EXCLUSIVE on the new table only; CONCURRENTLY-free index
--   builds take SHARE locks on dr_drive_storage_object / dr_drive_node
-- lock_timeout: 2s
-- statement_timeout: 30s

CREATE INDEX IF NOT EXISTS ix_dr_drive_storage_object_tenant_node_status
    ON dr_drive_storage_object (tenant_id, node_id, lifecycle_status);

CREATE INDEX IF NOT EXISTS ix_dr_drive_node_space_status_type
    ON dr_drive_node (tenant_id, space_id, lifecycle_status, node_type);

CREATE TABLE IF NOT EXISTS dr_drive_app_storage_daily (
    id                VARCHAR(64)  PRIMARY KEY,
    tenant_id         VARCHAR(64)  NOT NULL,
    app_id            VARCHAR(128) NOT NULL,
    app_resource_type VARCHAR(64)  NOT NULL,
    app_resource_id   VARCHAR(128) NOT NULL,
    usage_date        DATE         NOT NULL,
    used_bytes        BIGINT       NOT NULL DEFAULT 0,
    object_count      BIGINT       NOT NULL DEFAULT 0,
    file_count        BIGINT       NOT NULL DEFAULT 0,
    captured_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_dr_drive_app_storage_daily_app_id
        CHECK (app_id = btrim(app_id) AND length(app_id) BETWEEN 1 AND 128 AND app_id ~ '^[A-Za-z0-9._:@-]+$'),
    CONSTRAINT ck_dr_drive_app_storage_daily_resource_type
        CHECK (app_resource_type = btrim(app_resource_type) AND length(app_resource_type) BETWEEN 1 AND 64 AND app_resource_type ~ '^[A-Za-z0-9._:@-]+$'),
    CONSTRAINT ck_dr_drive_app_storage_daily_resource_id
        CHECK (app_resource_id = btrim(app_resource_id) AND length(app_resource_id) BETWEEN 1 AND 128 AND app_resource_id ~ '^[A-Za-z0-9._:@-]+$'),
    CONSTRAINT ck_dr_drive_app_storage_daily_counts
        CHECK (used_bytes >= 0 AND object_count >= 0 AND file_count >= 0)
);

COMMENT ON TABLE dr_drive_app_storage_daily IS 'Per-application resident storage gauge per day (app-profile spaces); populated by quota recalculation';
COMMENT ON COLUMN dr_drive_app_storage_daily.app_id IS 'Caller application id; for Deploy planes the deployment application public uuid';
COMMENT ON COLUMN dr_drive_app_storage_daily.used_bytes IS 'Sum of active storage-object bytes in the app-bound spaces (tenant-quota semantics)';

CREATE UNIQUE INDEX IF NOT EXISTS ux_dr_drive_app_storage_daily_scope_day
    ON dr_drive_app_storage_daily (tenant_id, app_id, app_resource_type, app_resource_id, usage_date);

CREATE INDEX IF NOT EXISTS ix_dr_drive_app_storage_daily_tenant_app_date
    ON dr_drive_app_storage_daily (tenant_id, app_id, usage_date DESC);
