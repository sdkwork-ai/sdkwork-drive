-- sdkwork:migration
-- id: 0017_drive_retire_unwired_app_storage_daily
-- engine: postgres
-- module: sdkwork-drive
-- purpose: Retire dr_drive_app_storage_daily. The daily gauge table added by
--   0014_drive_app_storage_statistics has no runtime reader or writer; the
--   live summarize_app_storage query remains the authoritative app footprint
--   path.
-- reversible: false
-- rollback: forward-fix
-- transactional: true
-- lock: exclusive
-- lock_timeout: 2s
-- statement_timeout: 30s

BEGIN;

DROP TABLE IF EXISTS dr_drive_app_storage_daily;

COMMIT;
