#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const baseline = readFileSync(path.join(ROOT, 'database/ddl/baseline/postgres/0001_drive_baseline.sql'), 'utf8');
const up = readFileSync(path.join(ROOT, 'database/migrations/postgres/0015_drive_reference_indexes.up.sql'), 'utf8');
const down = readFileSync(path.join(ROOT, 'database/migrations/postgres/0015_drive_reference_indexes.down.sql'), 'utf8');
const expected = ["idx_dr_drive_node_space_id","idx_dr_drive_node_parent_node_id","idx_dr_drive_node_shortcut_target_node_id","idx_dr_drive_website_root_space_id","idx_dr_drive_website_root_selected_folder_node_id","idx_dr_drive_website_root_active_node_id","idx_dr_drive_website_root_generation_root_node_id","idx_dr_drive_space_website_profile_default_root_id","idx_dr_drive_website_sync_website_root_id","idx_dr_drive_website_sync_space_id","idx_dr_drive_website_sync_staging_node_id","idx_dr_drive_root_scope_subscription_space_id","idx_dr_drive_root_scope_subscription_root_node_id","idx_dr_drive_node_permission_node_id","idx_dr_drive_node_share_link_node_id","idx_dr_drive_node_comment_node_id","idx_dr_drive_node_comment_reply_node_id","idx_dr_drive_node_comment_reply_comment_id","idx_dr_drive_node_favorite_node_id","idx_dr_drive_node_property_node_id","idx_dr_drive_node_label_node_id","idx_dr_drive_node_label_label_id","idx_dr_drive_watch_channel_space_id","idx_dr_drive_watch_channel_node_id","idx_dr_drive_upload_session_space_id","idx_dr_drive_upload_session_node_id","idx_dr_drive_storage_provider_binding_space_id","idx_dr_drive_logical_bucket_provider_binding_logical_bucket_id","idx_dr_drive_download_package_storage_provider_id","idx_dr_drive_storage_object_node_id","idx_dr_drive_storage_object_storage_provider_id","idx_dr_drive_node_version_space_id","idx_dr_drive_node_version_node_id","idx_dr_drive_node_version_storage_object_id","idx_dr_drive_node_version_restored_from_version_id","idx_dr_drive_space_version_policy_space_id","idx_dr_drive_node_version_policy_space_id","idx_dr_drive_node_version_policy_node_id","idx_dr_drive_upload_item_space_id","idx_dr_drive_upload_item_node_id","idx_dr_drive_upload_item_upload_session_id","idx_dr_drive_upload_item_storage_provider_id","idx_dr_drive_upload_part_upload_item_id","idx_dr_drive_upload_part_upload_session_id","idx_dr_drive_file_sensitive_operation_space_id","idx_dr_drive_file_sensitive_operation_node_id","idx_dr_drive_file_sensitive_operation_storage_object_id","idx_dr_drive_file_sensitive_operation_upload_item_id","idx_dr_drive_file_sensitive_operation_maintenance_job_id","idx_dr_drive_sandbox_mutation_operation_sandbox_id","idx_dr_drive_storage_migration_source_provider_id","idx_dr_drive_storage_migration_target_provider_id","idx_dr_drive_storage_migration_item_storage_object_id"];
for (const name of expected) {
  assert.ok(name.length <= 63, `index name too long: ${name}`);
  assert.ok(baseline.includes(`CREATE INDEX IF NOT EXISTS ${name}`), `baseline missing ${name}`);
  assert.ok(up.includes(`CREATE INDEX CONCURRENTLY IF NOT EXISTS ${name}`), `up missing ${name}`);
  assert.ok(down.includes(`DROP INDEX CONCURRENTLY IF EXISTS ${name}`), `down missing ${name}`);
}
process.stdout.write('drive-reference-indexes.contract.test.mjs passed (' + expected.length + ' indexes)\n');
