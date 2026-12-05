#![allow(clippy::result_large_err)]

mod app_context;
mod audit;
mod auth;
mod binding_handlers;
mod bucket_handlers;
mod cache_control;
mod config;
mod dto;
mod error;
mod handlers;
pub mod http_route_manifest;
mod locale;
mod logical_bucket_handlers;
mod migration_copier;
mod migration_handlers;
mod object_handlers;
mod object_store;
mod overview_handlers;
mod provider_account_defaults;
mod provider_account_handlers;
mod provider_handlers;
mod provider_kind_handlers;
mod provider_lookup;
mod provider_mappers;
mod provider_readiness;
mod rate_limit;
mod response;
mod route_paths;
mod routes;
mod state;
mod tencent_appid;
mod validators;
mod web_bootstrap;

pub use config::{AdminStorageConfig, DriveAdminStorageObjectStoreAdapter};
pub use http_route_manifest::storage_route_manifest;
pub use provider_account_defaults::{
    bootstrap_storage_provider_defaults, bootstrap_storage_provider_defaults_from_env,
    StorageBootstrapEnv, StorageBootstrapOutcome,
};
pub use routes::*;
pub use state::AdminStorageState;
pub use web_bootstrap::{
    derive_drive_storage_context_from_web_context, wrap_router_with_iam_web_framework,
    wrap_router_with_web_framework, wrap_router_with_web_framework_from_env,
};

use sdkwork_web_core::HttpRouteManifest;
use sqlx::PgPool;

pub fn gateway_route_manifest() -> HttpRouteManifest {
    storage_route_manifest()
}

pub fn gateway_mount(pool: PgPool) -> axum::Router {
    build_router_with_pool(pool)
}
