-- sdkwork:migration
-- id: 0015_drive_reference_indexes
-- engine: postgres
-- module: drive
-- purpose: Add leading supporting indexes for foreign-key/reference columns
--   (DATABASE_SPEC.md section 10.1, DB180) so parent mutations and joins do not
--   scan child tables.
-- reversible: true
-- rollback: down-migration
-- transactional: false
-- lock: share-update-exclusive (concurrent builds; does not block reads/writes)
-- lock_timeout: 5s
-- statement_timeout: 60min
--
-- Run each statement outside a transaction (CREATE INDEX CONCURRENTLY is
-- rejected inside one). An interrupted build may leave an invalid index; drop
-- that exact invalid index and rerun.

SET lock_timeout = '5s';
SET statement_timeout = '60min';

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_space_id
    ON dr_drive_node (space_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_parent_node_id
    ON dr_drive_node (parent_node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_shortcut_target_node_id
    ON dr_drive_node (shortcut_target_node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_website_root_space_id
    ON dr_drive_website_root (space_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_website_root_selected_folder_node_id
    ON dr_drive_website_root (selected_folder_node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_website_root_active_node_id
    ON dr_drive_website_root (active_node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_website_root_generation_root_node_id
    ON dr_drive_website_root_generation (root_node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_space_website_profile_default_root_id
    ON dr_drive_space_website_profile (default_root_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_website_sync_website_root_id
    ON dr_drive_website_sync (website_root_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_website_sync_space_id
    ON dr_drive_website_sync (space_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_website_sync_staging_node_id
    ON dr_drive_website_sync (staging_node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_root_scope_subscription_space_id
    ON dr_drive_root_scope_subscription (space_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_root_scope_subscription_root_node_id
    ON dr_drive_root_scope_subscription (root_node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_permission_node_id
    ON dr_drive_node_permission (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_share_link_node_id
    ON dr_drive_node_share_link (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_comment_node_id
    ON dr_drive_node_comment (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_comment_reply_node_id
    ON dr_drive_node_comment_reply (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_comment_reply_comment_id
    ON dr_drive_node_comment_reply (comment_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_favorite_node_id
    ON dr_drive_node_favorite (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_property_node_id
    ON dr_drive_node_property (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_label_node_id
    ON dr_drive_node_label (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_label_label_id
    ON dr_drive_node_label (label_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_watch_channel_space_id
    ON dr_drive_watch_channel (space_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_watch_channel_node_id
    ON dr_drive_watch_channel (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_upload_session_space_id
    ON dr_drive_upload_session (space_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_upload_session_node_id
    ON dr_drive_upload_session (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_storage_provider_binding_space_id
    ON dr_drive_storage_provider_binding (space_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_logical_bucket_provider_binding_logical_bucket_id
    ON dr_drive_logical_bucket_provider_binding (logical_bucket_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_download_package_storage_provider_id
    ON dr_drive_download_package (storage_provider_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_storage_object_node_id
    ON dr_drive_storage_object (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_storage_object_storage_provider_id
    ON dr_drive_storage_object (storage_provider_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_version_space_id
    ON dr_drive_node_version (space_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_version_node_id
    ON dr_drive_node_version (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_version_storage_object_id
    ON dr_drive_node_version (storage_object_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_version_restored_from_version_id
    ON dr_drive_node_version (restored_from_version_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_space_version_policy_space_id
    ON dr_drive_space_version_policy (space_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_version_policy_space_id
    ON dr_drive_node_version_policy (space_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_node_version_policy_node_id
    ON dr_drive_node_version_policy (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_upload_item_space_id
    ON dr_drive_upload_item (space_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_upload_item_node_id
    ON dr_drive_upload_item (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_upload_item_upload_session_id
    ON dr_drive_upload_item (upload_session_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_upload_item_storage_provider_id
    ON dr_drive_upload_item (storage_provider_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_upload_part_upload_item_id
    ON dr_drive_upload_part (upload_item_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_upload_part_upload_session_id
    ON dr_drive_upload_part (upload_session_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_file_sensitive_operation_space_id
    ON dr_drive_file_sensitive_operation (space_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_file_sensitive_operation_node_id
    ON dr_drive_file_sensitive_operation (node_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_file_sensitive_operation_storage_object_id
    ON dr_drive_file_sensitive_operation (storage_object_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_file_sensitive_operation_upload_item_id
    ON dr_drive_file_sensitive_operation (upload_item_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_file_sensitive_operation_maintenance_job_id
    ON dr_drive_file_sensitive_operation (maintenance_job_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_sandbox_mutation_operation_sandbox_id
    ON dr_drive_sandbox_mutation_operation (sandbox_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_storage_migration_source_provider_id
    ON dr_drive_storage_migration (source_provider_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_storage_migration_target_provider_id
    ON dr_drive_storage_migration (target_provider_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_dr_drive_storage_migration_item_storage_object_id
    ON dr_drive_storage_migration_item (storage_object_id);
