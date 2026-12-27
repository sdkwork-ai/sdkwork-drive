-- sdkwork:migration
-- id: 0016_drive_reference_indexes
-- engine: postgres
-- module: drive
-- purpose: Revert the reference/tenant supporting indexes.
-- reversible: true
-- rollback: down-migration
-- transactional: false
-- lock: share-update-exclusive (DROP INDEX CONCURRENTLY does not block reads/writes)
-- lock_timeout: 5s
-- statement_timeout: 60min

SET lock_timeout = '5s';
SET statement_timeout = '60min';

DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_website_root_generation_tenant_scope;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_domain_outbox_tenant_scope;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_storage_migration_item_tenant_scope;
