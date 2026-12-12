-- sdkwork:migration
-- id: 0014_drive_app_storage_statistics
-- engine: postgres
-- module: sdkwork-drive
-- purpose: Reverse 0014_drive_app_storage_statistics.
--
-- reversible: true
-- rollback: down-migration

DROP INDEX IF EXISTS ix_dr_drive_app_storage_daily_tenant_app_date;
DROP INDEX IF EXISTS ux_dr_drive_app_storage_daily_scope_day;
DROP TABLE IF EXISTS dr_drive_app_storage_daily;
DROP INDEX IF EXISTS ix_dr_drive_node_space_status_type;
DROP INDEX IF EXISTS ix_dr_drive_storage_object_tenant_node_status;
