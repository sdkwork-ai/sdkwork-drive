//! Authored API assembly bootstrap for SDKWork Drive.
//!
//! Drive has provider-specific startup and admin-storage configuration, so this file is
//! intentionally preserved by the assembly materializer. Business surfaces mount shared
//! infrastructure exactly once at the assembly boundary.

use sdkwork_web_bootstrap::WebModule;
use std::sync::Arc;

use axum::middleware;
use axum::Router;
use sdkwork_drive_config::DatabaseConfig;
use sdkwork_drive_http::infra::PostgresReadinessCheck;
use sdkwork_drive_workspace_service::application::download_service::ensure_production_download_token_signing_configured;
use sdkwork_drive_workspace_service::bootstrap::bootstrap_drive_database;
use sdkwork_drive_workspace_service::infrastructure::outbox_dispatch::ensure_domain_outbox_dispatcher;
use sdkwork_drive_workspace_service::infrastructure::sql::{
    connect_postgres_database_and_install_schema, postgres_pool_from_database_pool,
};
pub use sdkwork_web_bootstrap::ApiAssemblyContribution;
use sdkwork_web_core::HttpRouteManifest;

pub type ApiAssembly = ApiAssemblyContribution;

/// One-shot, best-effort bootstrap of the built-in storage plane.
///
/// A fresh deployment should come up with a usable default storage provider
/// without an operator clicking through the console. The run is idempotent and
/// deliberately fail-open: a bootstrap problem must not stop the dependency from
/// serving traffic, so it is logged and the request path continues.
///
/// Configuration is environment driven (`StorageBootstrapEnv`); the default
/// vendor is Tencent Cloud COS. One reusable account and provider
/// configuration is created per built-in cloud vendor, so the storage console
/// opens with an account the operator only has to edit.
///
/// The bootstrap writes structure only. Every account it creates keeps its
/// unmistakable placeholder credential, because a real key pair is supplied by
/// binding a provider account in the storage console — sealed in the account
/// center and rotatable there — never by a container environment variable.
/// Only three switches are read: `SDKWORK_DRIVE_BOOTSTRAP_STORAGE_PROVIDERS`,
/// `SDKWORK_DRIVE_BOOTSTRAP_TENANT_ID` (the platform tenant by default) and
/// `SDKWORK_DRIVE_DEFAULT_STORAGE_PROVIDER`.
static STORAGE_PROVIDER_BOOTSTRAP_STARTED: std::sync::atomic::AtomicBool =
    std::sync::atomic::AtomicBool::new(false);

async fn bootstrap_storage_providers_once(pool: sqlx::PgPool) {
    if STORAGE_PROVIDER_BOOTSTRAP_STARTED.swap(true, std::sync::atomic::Ordering::AcqRel) {
        return;
    }
    let config = match sdkwork_routes_storage_backend_api::AdminStorageConfig::from_env() {
        Ok(config) => config,
        Err(error) => {
            tracing::warn!(
                target: "sdkwork.drive",
                event = "drive.storage.bootstrap.skipped",
                error = %error,
                "storage provider bootstrap skipped: invalid admin storage config"
            );
            return;
        }
    };
    let started_at = std::time::Instant::now();
    match tokio::time::timeout(
        std::time::Duration::from_secs(120),
        sdkwork_routes_storage_backend_api::bootstrap_storage_provider_defaults_from_env(
            pool, config,
        ),
    )
    .await
    {
        Ok(Ok(outcome)) => tracing::info!(
            target: "sdkwork.drive",
            event = "drive.storage.bootstrap.completed",
            providers_created = outcome.providers_created,
            accounts_created = outcome.accounts_created,
            credentials_seeded = outcome.credentials_seeded,
            default_provider_id = ?outcome.default_provider_id,
            tencent_skipped = ?outcome.tencent_skipped,
            elapsed_ms = started_at.elapsed().as_millis() as u64,
            "built-in storage providers bootstrapped"
        ),
        Ok(Err(error)) => tracing::warn!(
            target: "sdkwork.drive",
            event = "drive.storage.bootstrap.failed",
            error = %error,
            "storage provider bootstrap failed; continuing without it"
        ),
        Err(_) => tracing::warn!(
            target: "sdkwork.drive",
            event = "drive.storage.bootstrap.timeout",
            "storage provider bootstrap timed out; continuing without it"
        ),
    }
}

/// Drive App API route manifest for host gateway composition.
///
/// Host gateways that merge the unwrapped App surface contribution compose
/// this manifest into their own surface route inventory so the Web Framework
/// honors the App routes' declared authentication and permissions
/// (API_ASSEMBLY_SPEC §3).
pub fn app_api_route_manifest() -> HttpRouteManifest {
    sdkwork_routes_drive_app_api::app_route_manifest()
}

/// Drive Admin Storage backend route manifest for host gateway composition.
///
/// Same-origin dependency hosts mount the storage backend surface through
/// `assemble_backend_admin_storage_contribution_with_pool`; this manifest
/// must be composed into the host backend route inventory so auth resolution
/// matches the mounted router (API_ASSEMBLY_SPEC §3/§6.1).
///
/// It also projects the admin workspace routes (`spaces.admin.list`,
/// `files.admin.list`) because the admin storage center now owns space and file
/// governance next to provider/bucket governance, and a host that mounts the
/// contribution without declaring those routes would answer
/// `404 route-not-in-manifest` for them.
pub fn backend_admin_storage_route_manifest() -> HttpRouteManifest {
    let mut routes = sdkwork_routes_storage_backend_api::storage_route_manifest()
        .routes()
        .to_vec();
    routes.extend(
        sdkwork_routes_drive_backend_api::backend_admin_workspace_route_manifest()
            .routes()
            .iter()
            .cloned(),
    );
    HttpRouteManifest::from_owned_routes(routes)
}

pub struct BusinessRouterAssembly {
    pub router: Router,
}

async fn assemble_application_business_routes(pool: sqlx::PgPool) -> BusinessRouterAssembly {
    let mut router = Router::new();
    router = router.merge(sdkwork_routes_drive_app_api::gateway_mount_business(pool.clone()).await);
    router =
        router.merge(sdkwork_routes_drive_backend_api::gateway_mount_business(pool.clone()).await);
    router =
        router.merge(sdkwork_routes_drive_internal_api::gateway_mount_business(pool.clone()).await);
    router =
        router.merge(sdkwork_routes_drive_open_api::gateway_mount_business(pool.clone()).await);
    BusinessRouterAssembly { router }
}

pub async fn assemble_business_routes(pool: sqlx::PgPool) -> BusinessRouterAssembly {
    let application = assemble_application_business_routes(pool.clone()).await;
    let admin_storage = sdkwork_routes_storage_backend_api::gateway_mount_business(pool).await;
    BusinessRouterAssembly {
        router: application.router.merge(admin_storage),
    }
}

pub async fn assemble_business_routes_with_config(
    pool: sqlx::PgPool,
    admin_storage_config: sdkwork_routes_storage_backend_api::AdminStorageConfig,
) -> BusinessRouterAssembly {
    let application = assemble_application_business_routes(pool.clone()).await;
    let admin_storage = sdkwork_routes_storage_backend_api::gateway_mount_business_with_config(
        pool,
        admin_storage_config,
    )
    .await;
    BusinessRouterAssembly {
        router: application.router.merge(admin_storage),
    }
}

pub async fn assemble_business_routes_from_env() -> Result<BusinessRouterAssembly, String> {
    sdkwork_drive_security::ensure_drive_auth_policy_refresh_task();
    ensure_production_download_token_signing_configured()
        .map_err(|error| format!("download token signing config invalid: {error}"))?;
    let database_config = DatabaseConfig::from_env()
        .map_err(|error| format!("resolve drive database config failed: {error}"))?;
    let pool = connect_postgres_database_and_install_schema(&database_config)
        .await
        .map_err(|error| format!("create drive database pool failed: {error}"))?;
    ensure_domain_outbox_dispatcher(pool.clone());
    let admin_storage_config =
        sdkwork_routes_storage_backend_api::AdminStorageConfig::from_env()
            .map_err(|error| format!("resolve admin storage config failed: {error}"))?;
    Ok(assemble_business_routes_with_config(pool, admin_storage_config).await)
}

/// Builds the raw Drive App API for a gateway-owned Web Framework layer.
pub async fn assemble_app_api_contribution() -> Result<ApiAssemblyContribution, String> {
    let database_config = DatabaseConfig::from_env()
        .map_err(|error| format!("resolve drive database config failed: {error}"))?;
    let pool = connect_postgres_database_and_install_schema(&database_config)
        .await
        .map_err(|error| format!("create drive database pool failed: {error}"))?;
    assemble_app_api_contribution_with_pool(pool).await
}

/// Builds the federated Drive App API contribution on a caller-owned pool.
///
/// The federated host merges the sdkwork-assets capability workspace, which
/// owns the mounted `/app/v3/api/assets` surface; drive mounts only its own
/// `/app/v3/api/drive` namespace here to keep axum route registration unique.
pub async fn assemble_app_api_contribution_with_pool(
    pool: sqlx::PgPool,
) -> Result<ApiAssemblyContribution, String> {
    sdkwork_drive_security::ensure_drive_auth_policy_refresh_task();
    ensure_production_download_token_signing_configured()
        .map_err(|error| format!("download token signing config invalid: {error}"))?;
    ensure_domain_outbox_dispatcher(pool.clone());

    if let Some(config) = sdkwork_routes_drive_app_api::deploy_sandbox_config_from_env() {
        sdkwork_routes_drive_app_api::ensure_deploy_sandbox_volume(&pool, &config)
            .await
            .map_err(|error| format!("ensure deploy sandbox volume failed: {error}"))?;
    }

    let route_manifest = sdkwork_routes_drive_app_api::app_route_manifest();
    let router =
        sdkwork_routes_drive_app_api::build_app_business_router_without_asset_surface(pool.clone());
    ApiAssemblyContribution::from_manifest(
        "sdkwork-drive",
        "SDKWork Drive App API",
        router,
        route_manifest,
        vec![sdkwork_routes_drive_app_api::drive_app_context_injector()],
        Arc::new(sdkwork_drive_http::infra::PostgresReadinessCheck::new(pool)),
    )
}

pub async fn assemble_business_routes_with_process_pool(
    process_pool: &sdkwork_database_sqlx::DatabasePool,
) -> Result<BusinessRouterAssembly, String> {
    sdkwork_drive_security::ensure_drive_auth_policy_refresh_task();
    ensure_production_download_token_signing_configured()
        .map_err(|error| format!("download token signing config invalid: {error}"))?;
    bootstrap_drive_database(process_pool.clone()).await?;
    let pool = postgres_pool_from_database_pool(process_pool)?;
    ensure_domain_outbox_dispatcher(pool.clone());
    let admin_storage_config =
        sdkwork_routes_storage_backend_api::AdminStorageConfig::from_env()
            .map_err(|error| format!("resolve admin storage config failed: {error}"))?;
    Ok(assemble_business_routes_with_config(pool, admin_storage_config).await)
}

pub async fn assemble_backend_business_router_from_env() -> Result<BusinessRouterAssembly, String> {
    sdkwork_drive_security::ensure_drive_auth_policy_refresh_task();
    ensure_production_download_token_signing_configured()
        .map_err(|error| format!("download token signing config invalid: {error}"))?;
    let database_config = DatabaseConfig::from_env()
        .map_err(|error| format!("resolve drive database config failed: {error}"))?;
    let pool = connect_postgres_database_and_install_schema(&database_config)
        .await
        .map_err(|error| format!("create drive database pool failed: {error}"))?;
    ensure_domain_outbox_dispatcher(pool.clone());
    let admin_storage_config =
        sdkwork_routes_storage_backend_api::AdminStorageConfig::from_env()
            .map_err(|error| format!("resolve admin storage config failed: {error}"))?;
    let drive_backend =
        sdkwork_routes_drive_backend_api::gateway_mount_business(pool.clone()).await;
    let admin_storage = sdkwork_routes_storage_backend_api::gateway_mount_business_with_config(
        pool,
        admin_storage_config,
    )
    .await;
    Ok(BusinessRouterAssembly {
        router: drive_backend.merge(admin_storage),
    })
}

/// Drive Admin Storage backend surface for a composing gateway that owns the
/// Web Framework layer (same-origin dependency composition, API_ASSEMBLY_SPEC
/// §3/§6.1). Mirrors `sdkwork-api-rtc-assembly::assemble_backend_api_contribution_with_pool`:
/// the drive database module is bootstrapped on the shared pool, and the
/// storage business router derives its request context from the host web
/// framework instead of drive-owned domain injectors.
pub async fn assemble_backend_admin_storage_contribution_with_pool(
    pool: &sdkwork_database_sqlx::DatabasePool,
) -> Result<ApiAssemblyContribution, String> {
    bootstrap_drive_database(pool.clone()).await?;
    let pg_pool = postgres_pool_from_database_pool(pool)?;
    bootstrap_storage_providers_once(pg_pool.clone()).await;
    let admin_storage_config =
        sdkwork_routes_storage_backend_api::AdminStorageConfig::from_env()
            .map_err(|error| format!("resolve admin storage config failed: {error}"))?;
    let admin_storage_router =
        sdkwork_routes_storage_backend_api::build_admin_storage_business_router_for_host_framework(
            pg_pool.clone(),
            admin_storage_config,
        );
    // The admin storage center also governs drive spaces and file metadata.
    // Both surfaces share the host-owned Web Framework layer, so the workspace
    // router only needs the same drive-context derivation the storage router
    // installs; no drive-owned IAM layer is mounted here.
    let admin_workspace_router =
        sdkwork_routes_drive_backend_api::build_backend_admin_workspace_router(pg_pool.clone())
            .route_layer(middleware::from_fn(
                sdkwork_routes_storage_backend_api::derive_drive_storage_context_from_web_context,
            ));
    let router = admin_storage_router.merge(admin_workspace_router);
    ApiAssemblyContribution::from_manifest(
        "sdkwork-drive",
        "SDKWork Drive Admin Storage API",
        router,
        backend_admin_storage_route_manifest(),
        Vec::new(),
        Arc::new(PostgresReadinessCheck::new(pg_pool)),
    )
}

/// Same-origin embedding surface for a composing host gateway
/// (API_ASSEMBLY_SPEC §4.1.1).
///
/// An embedding host serves the surfaces drive declares as same-origin — the
/// App API (`/app/v3/api/drive/*`) and the Admin Storage backend surface
/// (`/backend/v3/api/drive/storage/*`) — and must install them as **one**
/// contribution. `ComposedApiAssembly::try_compose` rejects an owner selected
/// more than once, so a host that fetched the two surfaces from two entrypoints
/// cannot compose them at all, while a host that installed them as two modules
/// has the second silently dropped by `ApiModuleRegistry` and serves a partial
/// route surface (an opaque 404 on a surface its component contract declares as
/// served).
///
/// The contribution is built on the caller's process-shared PostgreSQL pool:
/// the drive database module is bootstrapped on that pool, and the storage
/// router derives its request context from the host Web Framework layer
/// (API_ASSEMBLY_SPEC §3/§6.1) instead of a drive-owned storage injector. The
/// App surfaces keep their own context injector, which only enriches the
/// request extensions and never rejects a request.
pub async fn assemble_same_origin_contribution_with_pool(
    pool: &sdkwork_database_sqlx::DatabasePool,
) -> Result<ApiAssemblyContribution, String> {
    sdkwork_drive_security::ensure_drive_auth_policy_refresh_task();
    ensure_production_download_token_signing_configured()
        .map_err(|error| format!("download token signing config invalid: {error}"))?;
    bootstrap_drive_database(pool.clone()).await?;
    let pg_pool = postgres_pool_from_database_pool(pool)?;
    ensure_domain_outbox_dispatcher(pg_pool.clone());
    bootstrap_storage_providers_once(pg_pool.clone()).await;

    if let Some(config) = sdkwork_routes_drive_app_api::deploy_sandbox_config_from_env() {
        sdkwork_routes_drive_app_api::ensure_deploy_sandbox_volume(&pg_pool, &config)
            .await
            .map_err(|error| format!("ensure deploy sandbox volume failed: {error}"))?;
    }

    let admin_storage_config =
        sdkwork_routes_storage_backend_api::AdminStorageConfig::from_env()
            .map_err(|error| format!("resolve admin storage config failed: {error}"))?;
    let router = sdkwork_routes_drive_app_api::build_app_business_router(pg_pool.clone()).merge(
        sdkwork_routes_storage_backend_api::build_admin_storage_business_router_for_host_framework(
            pg_pool.clone(),
            admin_storage_config,
        ),
    );
    let routes = sdkwork_routes_drive_app_api::app_route_manifest()
        .routes()
        .iter()
        .chain(
            sdkwork_routes_storage_backend_api::storage_route_manifest()
                .routes()
                .iter(),
        )
        .cloned()
        .collect();

    ApiAssemblyContribution::from_manifest(
        "sdkwork-drive",
        "SDKWork Drive Same-Origin API",
        router,
        HttpRouteManifest::from_owned_routes(routes),
        vec![sdkwork_routes_drive_app_api::drive_app_context_injector()],
        Arc::new(PostgresReadinessCheck::new(pg_pool)),
    )
}

/// Runs the Drive database lifecycle on the caller's process-shared pool
/// **without** mounting routes or resolving the admin-storage configuration.
///
/// This is the Drive half of the **explicit migration** path
/// (DATABASE_FRAMEWORK_SPEC §4.4.1). The serve path converges Drive inside
/// [`assemble_same_origin_contribution_with_pool`], which also builds routers and
/// reads `AdminStorageConfig` — a standalone gateway's `db-migrate` subcommand
/// must not pay for either, so it needs this route-free entrypoint.
///
/// Closing this entrypoint is what makes the drift repair instruction honest:
/// every module the serve path converges must also be converged by the explicit
/// migration command, otherwise a drifted Drive schema fails boot while naming a
/// command that cannot repair it — a permanent outage with a wrong fix
/// (DATABASE_FRAMEWORK_SPEC §4.4.1).
///
/// Whether forward migrations are applied stays governed by
/// `SDKWORK_DATABASE_AUTO_MIGRATE`, falling back to the Drive module manifest;
/// the migration command is what turns it on for its own process.
pub async fn ensure_database_lifecycle_with_pool(
    pool: sdkwork_database_sqlx::DatabasePool,
) -> Result<(), String> {
    bootstrap_drive_database(pool).await.map(|_| ())
}

/// Which owner mounts the `/app/v3/api/assets` surface.
#[derive(Clone, Copy, PartialEq, Eq)]
enum DriveAssetSurface {
    /// Standalone Drive mounts the asset routes itself.
    Standalone,
    /// The composing host mounts the sdkwork-assets capability that owns the
    /// asset surface, so Drive keeps only its `/app/v3/api/drive` namespace.
    Federated,
}

async fn assemble_drive_module(
    pool: sqlx::PgPool,
    asset_surface: DriveAssetSurface,
) -> Result<ApiAssembly, String> {
    sdkwork_drive_security::ensure_drive_auth_policy_refresh_task();
    ensure_production_download_token_signing_configured()
        .map_err(|error| format!("download token signing config invalid: {error}"))?;
    ensure_domain_outbox_dispatcher(pool.clone());
    bootstrap_storage_providers_once(pool.clone()).await;

    let admin_storage_config =
        sdkwork_routes_storage_backend_api::AdminStorageConfig::from_env()
            .map_err(|error| format!("resolve admin storage config failed: {error}"))?;
    let app_router = match asset_surface {
        DriveAssetSurface::Standalone => {
            sdkwork_routes_drive_app_api::build_app_business_router(pool.clone())
        }
        DriveAssetSurface::Federated => {
            sdkwork_routes_drive_app_api::build_app_business_router_without_asset_surface(
                pool.clone(),
            )
        }
    };
    let router = Router::new()
        .merge(app_router)
        .merge(sdkwork_routes_drive_backend_api::build_backend_business_router(pool.clone()))
        .merge(sdkwork_routes_drive_internal_api::build_internal_business_router(pool.clone()))
        .merge(sdkwork_routes_drive_open_api::build_open_business_router(
            pool.clone(),
        ))
        .merge(
            // The admin-storage handlers extract `DriveRequestContext`, and this
            // module's only registered domain injector is the Drive *app*
            // injector, which inserts the app-api context type. A composing host
            // (platform cloud gateway, Manager standalone gateway, Drive
            // standalone gateway) owns the Web Framework layer, so the storage
            // routes must derive their own context from the host-injected
            // `WebRequestContext`; mounting the plain business router leaves the
            // extension missing and turns every `/backend/v3/api/drive/storage/*`
            // request into the host-normalized `50001 "An internal error
            // occurred"` (the Storage Center outage). The derivation middleware
            // is a no-op when a drive-owned injector already inserted the context.
            sdkwork_routes_storage_backend_api::build_admin_storage_business_router_for_host_framework(
                pool.clone(),
                admin_storage_config,
            ),
        );
    let routes = sdkwork_routes_drive_app_api::gateway_route_manifest()
        .routes()
        .iter()
        .chain(
            sdkwork_routes_drive_backend_api::gateway_route_manifest()
                .routes()
                .iter(),
        )
        .chain(
            sdkwork_routes_drive_internal_api::gateway_route_manifest()
                .routes()
                .iter(),
        )
        .chain(
            sdkwork_routes_drive_open_api::gateway_route_manifest()
                .routes()
                .iter(),
        )
        .chain(
            sdkwork_routes_storage_backend_api::gateway_route_manifest()
                .routes()
                .iter(),
        )
        .cloned()
        .collect();

    ApiAssemblyContribution::from_manifest(
        "sdkwork-drive",
        "SDKWork Drive API",
        router,
        HttpRouteManifest::from_owned_routes(routes),
        vec![sdkwork_routes_drive_app_api::drive_app_context_injector()],
        Arc::new(PostgresReadinessCheck::new(pool)),
    )
}

/// Standalone Drive module: mounts every route this owner serves, including the
/// asset surface.
pub async fn assemble_api_router(pool: sqlx::PgPool) -> Result<ApiAssembly, String> {
    assemble_drive_module(pool, DriveAssetSurface::Standalone).await
}

/// Federated Drive module for a host that mounts the sdkwork-assets capability:
/// every Drive surface except `/app/v3/api/assets`, which that capability owns.
pub async fn assemble_federated_api_router(pool: sqlx::PgPool) -> Result<ApiAssembly, String> {
    assemble_drive_module(pool, DriveAssetSurface::Federated).await
}

pub async fn assemble_api_router_from_env() -> Result<ApiAssembly, String> {
    let database_config = DatabaseConfig::from_env()
        .map_err(|error| format!("resolve drive database config failed: {error}"))?;
    let pool = connect_postgres_database_and_install_schema(&database_config)
        .await
        .map_err(|error| format!("create drive database pool failed: {error}"))?;
    assemble_api_router(pool).await
}

/// Canonical Web Module definition for this application
/// (API_ASSEMBLY_SPEC §4.1.1): the complete HTTP surface — every route,
/// manifest, and OpenAPI document of this owner — as one installable module.
pub async fn web_module() -> Result<WebModule, String> {
    Ok(WebModule::from_contribution(
        assemble_api_router_from_env().await?,
    ))
}

/// Same as [`web_module`] but composed on a caller-owned PostgreSQL pool
/// (platform gateways, API_ASSEMBLY_SPEC §4.1.1).
///
/// Drive's authoritative storage server is PostgreSQL-only, so the platform
/// cloud gateway hands it the process-shared PostgreSQL pool rather than
/// letting the module open a second connection pool from the environment.
///
/// The platform gateway is a federated host: it mounts the sdkwork-assets
/// capability that owns `/app/v3/api/assets`. This module therefore installs
/// the federated Drive router (drive namespace only) instead of the standalone
/// router, which would re-mount the asset surface and make axum reject the
/// merged route table.
pub async fn web_module_with_postgres_pool(pool: sqlx::PgPool) -> Result<WebModule, String> {
    Ok(WebModule::from_contribution(
        assemble_federated_api_router(pool).await?,
    ))
}

#[cfg(test)]
mod tests {
    use sdkwork_web_contract::RouteAuth;

    use super::backend_admin_storage_route_manifest;

    #[test]
    fn admin_storage_manifest_projects_workspace_governance_routes() {
        // The admin storage contribution also mounts the drive workspace
        // governance routes. Hosts compose this manifest to resolve auth, so a
        // missing projection would turn the storage center's space/file pages
        // into `404 route-not-in-manifest` while the router still dispatches.
        let manifest = backend_admin_storage_route_manifest();
        for (method, path) in [
            ("GET", "/backend/v3/api/drive/storage/providers"),
            ("GET", "/backend/v3/api/drive/spaces"),
            ("GET", "/backend/v3/api/drive/files"),
        ] {
            let route = manifest.match_route(method, path).unwrap_or_else(|| {
                panic!("{method} {path} must be projected by the admin contribution manifest")
            });
            assert_eq!(
                RouteAuth::DualToken,
                route.auth,
                "{method} {path} must stay dual-token"
            );
        }
        assert!(
            manifest
                .match_route("GET", "/backend/v3/api/drive/labels")
                .is_none(),
            "business-only backend routes must not be pulled into the admin contribution"
        );
    }
}
