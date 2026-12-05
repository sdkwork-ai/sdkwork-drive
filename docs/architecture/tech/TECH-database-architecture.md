> Owner: SDKWork maintainers

# SDKWork Drive Database Architecture

SDKWork Drive uses PostgreSQL for authoritative server persistence. PostgreSQL is the only server runtime database: it is the server, Docker, Kubernetes, development, and production target.

**SQLite is a client-application engine only** (PC and mobile applications, which keep a private local cache and need no server). It is never a Drive gateway, backend, open, admin-storage, or install-worker profile: no server entrypoint accepts a SQLite URL, and no server crate compiles a SQLite driver.

- Schema Registry, PostgreSQL DDL, OpenAPI, and SDK contracts must stay synchronized.
- Health and dry-run output may expose only safe database facts: configured flag, engine, and max connection count. It must not expose URLs, usernames, passwords, hosts, file paths, or query strings.

## Runtime Configuration

Root package scripts define the local development modes:

- `pnpm dev --database postgres` resolves PostgreSQL configuration.
- `pnpm topology:plan` renders the same launch plan without starting services.

Every application-server development profile runs the app, backend, open, and admin storage API surfaces on PostgreSQL.

The Rust configuration boundary is `sdkwork-drive-config::DatabaseConfig`. It accepts:

- Explicit override: `SDKWORK_DATABASE_URL`.
- Runtime TOML file: `SDKWORK_DRIVE_CONFIG_FILE=./etc/drive.database.example.toml`, reading the `[database]` section.
- PostgreSQL structured fields: `SDKWORK_DATABASE_ENGINE=postgresql`, host, port, database name, username, password, `SDKWORK_DATABASE_SSL_MODE`, and max connections.

`DatabaseConfig` carries a single engine variant. A `sqlite:` URL, `SDKWORK_DATABASE_ENGINE=sqlite`, and a runtime TOML with `engine = "sqlite"` are all **rejected as configuration errors** rather than downgraded to a file-backed database. SQLite is rejected, not translated.

Configuration precedence is explicit URL, runtime TOML, then structured environment fields. `SDKWORK_DATABASE_URL` remains an explicit operator override and wins over TOML and structured fields.

PostgreSQL TOML supports either `url` or structured fields. Structured PostgreSQL config must provide `host`, `database`, `username`, and one of `password` or `password_file`; `password_file` is resolved relative to the TOML file location. Structured values are percent-encoded before building the PostgreSQL URL so service accounts such as `sdkwork` and secret values containing `/`, `+`, spaces, or `@` remain valid connection strings.

The pool is `sqlx::PgPool`, defaulting to 10 connections. There is no engine-specific sizing branch: one engine means one sizing rule.

## Runtime Boundary

The workspace service ships one installer:

- `crates/sdkwork-drive-workspace-service/src/infrastructure/sql/postgres_core.sql`

App, backend, open, and admin storage API startup all call `build_router_with_database_config`, which connects through `sdkwork-drive-workspace-service::infrastructure::sql` and installs the PostgreSQL schema. The runtime pool boundary is `sqlx::PgPool`; there is no `sqlx::AnyPool` indirection and therefore no second dialect to satisfy.

Runtime SQL must use PostgreSQL-compatible `$1`, `$2`, ... bind placeholders. Because only PostgreSQL executes these statements, `$NNN` bind names are the single supported form and SQLite-only `?1` placeholders are neither needed nor permitted.

Direct SQL in request handlers is still allowed for narrow API-specific read models, but shared business persistence must be implemented through workspace-service store ports. New SQL is validated against PostgreSQL semantics.

## Lifecycle And Migrations

`database/database.manifest.json` declares the `postgres` engine as its only entry, and `database/ddl/baseline/postgres/0001_drive_baseline.sql` is the greenfield snapshot. Governed assets live under:

- `database/ddl/baseline/postgres/0001_drive_baseline.sql` — greenfield snapshot
- `database/migrations/postgres/0002_*` — outbox pending-dispatch partial index
- `database/migrations/postgres/0003_*` — tenant quota policy table

Production upgrades run through `pnpm db:migrate` (`sdkwork-database-cli`). There is no runtime schema installer for a local file database and no legacy-file boot upgrade path.

Domain outbox claim uses `FOR UPDATE SKIP LOCKED`. Multi-instance cloud deployments must run outbox dispatch from `sdkwork-drive-install-worker` with `SDKWORK_DRIVE_DOMAIN_OUTBOX_EMBEDDED_DISPATCH=false` on API pods; single-writer leases are PostgreSQL advisory locks, not file locks.

## Schema Rules

- Every installed table and index must be listed in `docs/schema-registry/tables/*.yaml`.
- There is one DDL baseline (PostgreSQL); schema parity is checked within it rather than across engines.
- Core identity fields use `varchar(64)` logical IDs in the Drive runtime.
- Object bytes live in configured storage providers; database metadata remains the source of truth for Drive nodes, versions, upload sessions, package downloads, permissions, audit, and maintenance history.
- New schema changes must update the PostgreSQL DDL, schema registry, API contracts if exposed, and contract tests in the same change.

## Client Applicability

A client application (PC or mobile) may embed SQLite for its private, on-device data. That decision belongs to the client repository and its own `SDKWORK_DATABASE_ENGINE=sqlite` / `SDKWORK_DATABASE_FILE` configuration; it never reaches a server crate, a server image, or the Drive gateway deployment. A server-side SQLite code path is a defect, not a supported profile.
