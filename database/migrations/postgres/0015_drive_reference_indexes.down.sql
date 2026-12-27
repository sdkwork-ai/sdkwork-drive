-- sdkwork:migration
-- id: 0015_drive_reference_indexes
-- engine: postgres
-- module: drive
-- purpose: Revert the reference/FK supporting indexes.
-- reversible: true
-- rollback: down-migration
-- transactional: false
-- lock: share-update-exclusive (DROP INDEX CONCURRENTLY does not block reads/writes)
-- lock_timeout: 5s
-- statement_timeout: 60min

SET lock_timeout = '5s';
SET statement_timeout = '60min';

DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_space_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_parent_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_shortcut_target_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_website_root_space_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_website_root_selected_folder_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_website_root_active_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_website_root_generation_root_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_space_website_profile_default_root_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_website_sync_website_root_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_website_sync_space_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_website_sync_staging_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_root_scope_subscription_space_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_root_scope_subscription_root_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_permission_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_share_link_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_comment_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_comment_reply_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_comment_reply_comment_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_favorite_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_property_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_label_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_label_label_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_watch_channel_space_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_watch_channel_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_upload_session_space_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_upload_session_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_storage_provider_binding_space_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_logical_bucket_provider_binding_logical_bucket_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_download_package_storage_provider_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_storage_object_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_storage_object_storage_provider_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_version_space_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_version_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_version_storage_object_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_version_restored_from_version_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_space_version_policy_space_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_version_policy_space_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_node_version_policy_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_upload_item_space_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_upload_item_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_upload_item_upload_session_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_upload_item_storage_provider_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_upload_part_upload_item_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_upload_part_upload_session_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_file_sensitive_operation_space_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_file_sensitive_operation_node_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_file_sensitive_operation_storage_object_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_file_sensitive_operation_upload_item_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_file_sensitive_operation_maintenance_job_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_sandbox_mutation_operation_sandbox_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_storage_migration_source_provider_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_storage_migration_target_provider_id;
DROP INDEX CONCURRENTLY IF EXISTS idx_dr_drive_storage_migration_item_storage_object_id;
