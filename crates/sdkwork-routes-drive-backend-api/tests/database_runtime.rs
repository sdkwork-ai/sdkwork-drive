use sdkwork_drive_config::{DatabaseConfig, DatabaseEngine};
use sdkwork_routes_drive_backend_api::build_router_with_database_config;

/// The backend API is a server surface: SQLite is a client-application engine only.
///
/// This replaces `backend_runtime_accepts_sqlite_database_config`, which asserted
/// the opposite. A server router must never come up on a SQLite file: the
/// schema, the concurrency model and the migration lifecycle are PostgreSQL's,
/// and a silent SQLite fallback in a deployment would fork a tenant's data into
/// a file no other replica can read.
#[test]
fn backend_runtime_rejects_sqlite_database_config() {
    DatabaseConfig::from_url_with_max_connections("sqlite::memory:", 1)
        .expect_err("server runtime must reject SQLite URLs");
}

#[test]
fn backend_runtime_recognizes_postgres_database_engine() {
    let config = DatabaseConfig::from_url_with_max_connections(
        "postgresql://sdkwork_ai_dev:secret@127.0.0.1:65535/sdkwork_ai_dev",
        5,
    )
    .expect("postgres config should parse");

    assert_eq!(config.engine(), DatabaseEngine::Postgresql);
}
