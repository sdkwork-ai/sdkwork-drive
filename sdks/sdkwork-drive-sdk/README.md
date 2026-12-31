# sdkwork-drive-sdk

Domain: drive
Capability: drive
Package type: sdk-family
Status: standardized

This README is the SDKWork module entrypoint for `sdkwork-drive-sdk`. The machine-readable component contract is `specs/component.spec.json`; canonical standards are under `../../../sdkwork-specs/`.

## Public API

- `.`

## Required SDK Surface

- `SdkworkDriveOpenClient`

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
<!-- sdkwork-docs:hash=28c67f5723bdaaaf32df3fa0de41a02d064ca694384e84bc6eb8caa4b0c9d19d template=1 -->
## SDK Capability Reference (Generated)

> Generated from `sdk-manifest.json`, `specs/component.spec.json`, and the family OpenAPI contract by `sdkwork-specs/tools/sync-sdk-docs.mjs`. Do not edit this block by hand; run the sync command after regenerating the SDK.

### Contract

| Fact | Value |
| --- | --- |
| Title | SDKWork Drive Open API SDK |
| SDK family | `sdkwork-drive-sdk` |
| SDK owner | `sdkwork-drive` |
| API authority | `sdkwork-drive.open` |
| Surface | `open-api` |
| API prefix | `/open/v3/api` |
| Protocol | `http-openapi` |
| Auth | anonymous |
| Primary client | `SdkworkDriveOpenClient` |
| License | `AGPL-3.0-or-later` |

### Resource Operations

| Resource | Action | HTTP | Auth | Call path | Summary |
| --- | --- | --- | --- | --- | --- |
| `driveOpen.openShareLinks` | `retrieve` | `GET /open/v3/api/drive/share_links/{token}` | anonymous | `driveOpen.openShareLinks.retrieve` | - |
| `driveOpen.openShareLinks.downloadUrls` | `create` | `POST /open/v3/api/drive/share_links/{token}/download_url` | anonymous | `driveOpen.openShareLinks.downloadUrls.create` | - |

### Language Packages

| Language | Package | Install | Workspace | Status |
| --- | --- | --- | --- | --- |
| TypeScript | `@sdkwork/drive-sdk` | `npm install @sdkwork/drive-sdk` | `sdkwork-drive-sdk-typescript` | materialized |
| Python | `sdkwork-drive-sdk` | `pip install sdkwork-drive-sdk` | `sdkwork-drive-sdk-python` | materialized |
| Go | `github.com/sdkwork/sdkwork-drive-sdk` | `go get github.com/sdkwork/sdkwork-drive-sdk` | `sdkwork-drive-sdk-go` | materialized |
| Java | `com.sdkwork:sdkwork-drive-sdk` | `mvn dependency:get -Dartifact=com.sdkwork:sdkwork-drive-sdk:LATEST` | `sdkwork-drive-sdk-java` | materialized |
| Rust | `sdkwork-drive-sdk` | `cargo add sdkwork-drive-sdk` | `sdkwork-drive-sdk-rust` | materialized |
| Flutter | `sdkwork_drive_sdk` | `flutter pub add sdkwork_drive_sdk` | `sdkwork-drive-sdk-flutter` | materialized |

### Dependency SDKs

No dependency SDKs declared (`sdkDependencies: []`).

### Agent And Machine Entrypoints

- [AGENTS.md](AGENTS.md) — agent integration guide
- [sdk-capabilities.json](sdk-capabilities.json) — machine-readable capability index
- [drive-sdk-integration/SKILL.md](skills/drive-sdk-integration/SKILL.md) — integration skill (declared in [skills/README.md](skills/README.md))
- Generated language READMEs: `sdkwork-drive-sdk-typescript/generated/server-openapi/README.md`, `sdkwork-drive-sdk-python/generated/server-openapi/README.md`, `sdkwork-drive-sdk-go/generated/server-openapi/README.md`, `sdkwork-drive-sdk-java/generated/server-openapi/README.md`, `sdkwork-drive-sdk-rust/generated/server-openapi/README.md`, `sdkwork-drive-sdk-flutter/generated/server-openapi/README.md`

### Regenerate And Verify

Run from the repository root:

```bash
node sdks/sdkwork-drive-sdk/bin/generate-sdk.mjs
node ../sdkwork-specs/tools/sync-sdk-docs.mjs --repo .
node ../sdkwork-specs/tools/check-sdk-docs-standard.mjs --repo .
```

### License

`AGPL-3.0-or-later` — see repository [LICENSE](../../LICENSE).
<!-- sdkwork:sdk-docs:end -->
