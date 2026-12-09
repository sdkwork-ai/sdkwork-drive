//! Per-user upload usage and history projections.
//!
//! Usage is defined over completed uploads whose Drive node is still active:
//! that is what a user's uploads currently occupy, and a deleted or trashed
//! node stops counting.

/// Bytes and upload count currently attributed to one user.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct DriveUploadUsageSummary {
    pub used_bytes: i64,
    pub upload_count: i64,
}

/// One upload history row for a user.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DriveUploadRecord {
    pub id: String,
    pub file_name: String,
    pub content_type: String,
    pub content_length: i64,
    pub status: String,
    pub space_id: String,
    pub node_id: String,
    pub app_resource_type: String,
    pub scene: Option<String>,
    pub created_at_epoch_ms: i64,
}
