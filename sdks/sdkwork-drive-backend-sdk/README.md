# sdkwork-drive-backend-sdk

Domain: drive
Capability: drive
Package type: sdk-family
Status: standardized

This README is the SDKWork module entrypoint for `sdkwork-drive-backend-sdk`. The machine-readable component contract is `specs/component.spec.json`; canonical standards are under `../../../sdkwork-specs/`.

## Public API

- `.`

## Required SDK Surface

- `SdkworkDriveBackendClient`

## Configuration

Configuration keys, runtime entrypoints, and integration contracts are declared in `specs/component.spec.json`. Shared modules must receive configuration through typed bootstrap or service boundaries rather than reading host-local environment state directly.

## SaaS/Private/Local Behavior

This component follows the deployment and runtime rules referenced by its `canonicalSpecs` entries. SaaS, private, and local behavior must stay compatible with the relevant SDKWork specs before implementation changes are made.

## Security

Do not add secrets, live tokens, manual auth headers, or app-local credential handling to this module. Protected API and SDK access must use the generated SDK or approved service boundary declared in the component contract.

## Extension Points

Extension points are limited to public exports, runtime entrypoints, SDK clients, events, and config keys declared in `specs/component.spec.json`.

## Verification

- `node sdks/test/verify-sdk-ownership-boundaries.test.mjs`

## Owner And Status

Owner and lifecycle status are tracked in `specs/component.spec.json`. Update that contract before changing public integration behavior.

<!-- sdkwork:sdk-docs:start -->
<!-- sdkwork-docs:hash=91cca4123072161a27203a7c6d9b32889dedbb33235c9dd57a9ad0a54ddd5661 template=1 -->
## SDK Capability Reference (Generated)

> Generated from `sdk-manifest.json`, `specs/component.spec.json`, and the family OpenAPI contract by `sdkwork-specs/tools/sync-sdk-docs.mjs`. Do not edit this block by hand; run the sync command after regenerating the SDK.

### Contract

| Fact | Value |
| --- | --- |
| Title | SDKWork Drive Backend API SDK |
| SDK family | `sdkwork-drive-backend-sdk` |
| SDK owner | `sdkwork-drive` |
| API authority | `sdkwork-drive.backend` |
| Surface | `backend-api` |
| API prefix | `/backend/v3/api` |
| Protocol | `http-openapi` |
| Auth | dual-token |
| Primary client | `SdkworkDriveBackendClient` |
| License | `AGPL-3.0-or-later` |

### Resource Operations

| Resource | Action | HTTP | Auth | Call path | Summary |
| --- | --- | --- | --- | --- | --- |
| `drive.auditEvents` | `list` | `GET /backend/v3/api/drive/audit_events` | dual-token | `drive.auditEvents.list` | - |
| `drive.labels` | `list` | `GET /backend/v3/api/drive/labels` | dual-token | `drive.labels.list` | List Drive label definitions |
| `drive.labels` | `create` | `POST /backend/v3/api/drive/labels` | dual-token | `drive.labels.create` | Create a Drive label definition |
| `drive.labels` | `retrieve` | `GET /backend/v3/api/drive/labels/{labelId}` | dual-token | `drive.labels.retrieve` | Get a Drive label definition |
| `drive.labels` | `update` | `PATCH /backend/v3/api/drive/labels/{labelId}` | dual-token | `drive.labels.update` | Update a Drive label definition |
| `drive.labels` | `delete` | `DELETE /backend/v3/api/drive/labels/{labelId}` | dual-token | `drive.labels.delete` | Delete a Drive label definition |
| `drive.maintenance.jobs` | `list` | `GET /backend/v3/api/drive/maintenance/jobs` | dual-token | `drive.maintenance.jobs.list` | - |
| `drive.maintenance` | `objectSweep` | `POST /backend/v3/api/drive/maintenance/object_sweep` | dual-token | `drive.maintenance.objectSweep` | - |
| `drive.maintenance` | `uploadSessionSweep` | `POST /backend/v3/api/drive/maintenance/upload_session_sweep` | dual-token | `drive.maintenance.uploadSessionSweep` | - |
| `drive.maintenance` | `expiredUploadContentSweep` | `POST /backend/v3/api/drive/maintenance/expired_upload_content_sweep` | dual-token | `drive.maintenance.expiredUploadContentSweep` | - |
| `drive.maintenance` | `abandonedUploadTaskSweep` | `POST /backend/v3/api/drive/maintenance/abandoned_upload_task_sweep` | dual-token | `drive.maintenance.abandonedUploadTaskSweep` | - |
| `drive.quotas` | `retrieve` | `GET /backend/v3/api/drive/quotas` | dual-token | `drive.quotas.retrieve` | - |
| `drive.quotas` | `update` | `PUT /backend/v3/api/drive/quotas` | dual-token | `drive.quotas.update` | Update tenant quota policy |
| `drive.spaces.admin` | `list` | `GET /backend/v3/api/drive/spaces` | dual-token | `drive.spaces.admin.list` | - |
| `drive.files.admin` | `list` | `GET /backend/v3/api/drive/files` | dual-token | `drive.files.admin.list` | - |
| `drive.downloadPackages` | `list` | `GET /backend/v3/api/drive/download_packages` | dual-token | `drive.downloadPackages.list` | - |
| `drive.sandboxVolumes` | `list` | `GET /backend/v3/api/drive/sandbox_volumes` | dual-token | `drive.sandboxVolumes.list` | List server sandbox volumes |
| `drive.sandboxVolumes` | `create` | `POST /backend/v3/api/drive/sandbox_volumes` | dual-token | `drive.sandboxVolumes.create` | Create a server sandbox volume |
| `drive.sandboxVolumes` | `retrieve` | `GET /backend/v3/api/drive/sandbox_volumes/{sandboxId}` | dual-token | `drive.sandboxVolumes.retrieve` | Retrieve a server sandbox volume |
| `drive.sandboxVolumes` | `update` | `PATCH /backend/v3/api/drive/sandbox_volumes/{sandboxId}` | dual-token | `drive.sandboxVolumes.update` | Update a server sandbox volume |
| `drive.sandboxVolumes` | `delete` | `DELETE /backend/v3/api/drive/sandbox_volumes/{sandboxId}` | dual-token | `drive.sandboxVolumes.delete` | Delete a server sandbox volume |
| `drive.sandboxGrants` | `list` | `GET /backend/v3/api/drive/sandbox_volumes/{sandboxId}/grants` | dual-token | `drive.sandboxGrants.list` | List explicit sandbox grants |
| `drive.sandboxGrants` | `create` | `POST /backend/v3/api/drive/sandbox_volumes/{sandboxId}/grants` | dual-token | `drive.sandboxGrants.create` | Create an explicit sandbox grant |
| `drive.sandboxGrants` | `retrieve` | `GET /backend/v3/api/drive/sandbox_volumes/{sandboxId}/grants/{grantId}` | dual-token | `drive.sandboxGrants.retrieve` | Retrieve a sandbox grant |
| `drive.sandboxGrants` | `update` | `PATCH /backend/v3/api/drive/sandbox_volumes/{sandboxId}/grants/{grantId}` | dual-token | `drive.sandboxGrants.update` | Update a sandbox grant |
| `drive.sandboxGrants` | `delete` | `DELETE /backend/v3/api/drive/sandbox_volumes/{sandboxId}/grants/{grantId}` | dual-token | `drive.sandboxGrants.delete` | Delete a sandbox grant |

### Language Packages

| Language | Package | Install | Workspace | Status |
| --- | --- | --- | --- | --- |
| TypeScript | `@sdkwork/drive-backend-sdk` | `npm install @sdkwork/drive-backend-sdk` | `sdkwork-drive-backend-sdk-typescript` | materialized |
| Python | `sdkwork-drive-backend-sdk` | `pip install sdkwork-drive-backend-sdk` | `sdkwork-drive-backend-sdk-python` | materialized |
| Go | `github.com/sdkwork/sdkwork-drive-backend-sdk` | `go get github.com/sdkwork/sdkwork-drive-backend-sdk` | `sdkwork-drive-backend-sdk-go` | materialized |
| Java | `com.sdkwork:sdkwork-drive-backend-sdk` | `mvn dependency:get -Dartifact=com.sdkwork:sdkwork-drive-backend-sdk:LATEST` | `sdkwork-drive-backend-sdk-java` | materialized |
| Rust | `sdkwork-drive-backend-sdk` | `cargo add sdkwork-drive-backend-sdk` | `sdkwork-drive-backend-sdk-rust` | materialized |
| Flutter | `sdkwork_drive_backend_sdk` | `flutter pub add sdkwork_drive_backend_sdk` | `sdkwork-drive-backend-sdk-flutter` | materialized |

### Dependency SDKs

| Dependency workspace | Role | API authority | API prefix | Packages |
| --- | --- | --- | --- | --- |
| `sdkwork-iam-backend-sdk` | appbase-backend-management-capability | `sdkwork-iam-backend-api` | `/backend/v3/api` | go: github.com/sdkwork/sdkwork-iam-backend-sdk; java: com.sdkwork:sdkwork-iam-backend-sdk; python: sdkwork-iam-backend-sdk; rust: sdkwork-iam-backend-sdk; ty... |

### Agent And Machine Entrypoints

- [AGENTS.md](AGENTS.md) — agent integration guide
- [sdk-capabilities.json](sdk-capabilities.json) — machine-readable capability index
- [drive-backend-sdk-integration/SKILL.md](skills/drive-backend-sdk-integration/SKILL.md) — integration skill (declared in [skills/README.md](skills/README.md))
- Generated language READMEs: `sdkwork-drive-backend-sdk-typescript/generated/server-openapi/README.md`, `sdkwork-drive-backend-sdk-python/generated/server-openapi/README.md`, `sdkwork-drive-backend-sdk-go/generated/server-openapi/README.md`, `sdkwork-drive-backend-sdk-java/generated/server-openapi/README.md`, `sdkwork-drive-backend-sdk-rust/generated/server-openapi/README.md`, `sdkwork-drive-backend-sdk-flutter/generated/server-openapi/README.md`

### Regenerate And Verify

Run from the repository root:

```bash
node sdks/sdkwork-drive-backend-sdk/bin/generate-sdk.mjs
node ../sdkwork-specs/tools/sync-sdk-docs.mjs --repo .
node ../sdkwork-specs/tools/check-sdk-docs-standard.mjs --repo .
```

### License

`AGPL-3.0-or-later` — see repository [LICENSE](../../LICENSE).
<!-- sdkwork:sdk-docs:end -->
