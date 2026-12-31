# SDKWork Drive Internal SDK

Generated clients for the ingress-token-protected Drive Internal API.

- Authority: `openapi/sdkwork-drive-internal-api.openapi.yaml`
- Derived generator input: `openapi/sdkwork-drive-internal-api.sdkgen.yaml`
- Prefix: `/internal/v3/api`
- Surface: `internal`

Consumers must use the generated SDK or an approved typed facade. Raw HTTP clients, manual
ingress-token headers, and local DTO copies are forbidden.

<!-- sdkwork:sdk-docs:start -->
<!-- sdkwork-docs:hash=56e4e8593032c9978d4a5052c2620d4a96fb4dd34332baf19347c54119e66b91 template=1 -->
## SDK Capability Reference (Generated)

> Generated from `sdk-manifest.json`, `specs/component.spec.json`, and the family OpenAPI contract by `sdkwork-specs/tools/sync-sdk-docs.mjs`. Do not edit this block by hand; run the sync command after regenerating the SDK.

### Contract

| Fact | Value |
| --- | --- |
| Title | SDKWork Drive Internal API SDK |
| SDK family | `sdkwork-drive-internal-sdk` |
| SDK owner | `sdkwork-drive` |
| API authority | `sdkwork-drive-internal-api` |
| Surface | `internal-api` |
| API prefix | `/internal/v3/api` |
| Protocol | `http-openapi` |
| Auth | ingress-token |
| Primary client | `SdkworkDriveInternalClient` |
| License | `AGPL-3.0-or-later` |

### Resource Operations

| Resource | Action | HTTP | Auth | Call path | Summary |
| --- | --- | --- | --- | --- | --- |
| `driveInternalPublishing.rootScopeSubscriptions` | `create` | `POST /internal/v3/api/drive/root_scope_subscriptions` | ingress-token | `driveInternalPublishing.rootScopeSubscriptions.create` | Register a Knowledgebase sources/raw root scope |
| `driveInternalPublishing.rootScopeSubscriptions` | `retrieve` | `GET /internal/v3/api/drive/root_scope_subscriptions/{subscriptionUuid}` | ingress-token | `driveInternalPublishing.rootScopeSubscriptions.retrieve` | Retrieve a root scope subscription |
| `driveInternalPublishing.rootScopeEventDeliveries` | `replace` | `PUT /internal/v3/api/drive/root_scope_subscriptions/{subscriptionUuid}/event_delivery` | ingress-token | `driveInternalPublishing.rootScopeEventDeliveries.replace` | Ensure the signed Knowledgebase event delivery channel for a root scope |
| `driveInternalPublishing.websiteRoots` | `retrieve` | `GET /internal/v3/api/drive/website_roots/{websiteRootUuid}` | ingress-token | `driveInternalPublishing.websiteRoots.retrieve` | Retrieve a website delivery root |
| `driveInternalPublishing.websiteRootEventDeliveries` | `replace` | `PUT /internal/v3/api/drive/website_roots/{websiteRootUuid}/event_deliveries/{channelId}` | ingress-token | `driveInternalPublishing.websiteRootEventDeliveries.replace` | Ensure a signed WebsiteRoot event delivery channel |
| `driveInternalPublishing.driveResources` | `resolve` | `POST /internal/v3/api/drive/resource_resolutions` | ingress-token | `driveInternalPublishing.driveResources.resolve` | Resolve a root-qualified Drive resource |
| `driveInternalPublishing.driveResourceContent` | `retrieve` | `GET /internal/v3/api/drive/node_versions/{nodeVersionId}/content` | ingress-token | `driveInternalPublishing.driveResourceContent.retrieve` | Stream root-qualified immutable Drive content |

### Language Packages

| Language | Package | Install | Workspace | Status |
| --- | --- | --- | --- | --- |
| TypeScript | `@sdkwork/drive-internal-sdk` | `npm install @sdkwork/drive-internal-sdk` | `sdkwork-drive-internal-sdk-typescript` | materialized |
| Python | `sdkwork-drive-internal-sdk` | `pip install sdkwork-drive-internal-sdk` | `sdkwork-drive-internal-sdk-python` | materialized |
| Go | `github.com/sdkwork/sdkwork-drive-internal-sdk` | `go get github.com/sdkwork/sdkwork-drive-internal-sdk` | `sdkwork-drive-internal-sdk-go` | materialized |
| Java | `com.sdkwork:sdkwork-drive-internal-sdk` | `mvn dependency:get -Dartifact=com.sdkwork:sdkwork-drive-internal-sdk:LATEST` | `sdkwork-drive-internal-sdk-java` | materialized |
| Rust | `sdkwork-drive-internal-sdk` | `cargo add sdkwork-drive-internal-sdk` | `sdkwork-drive-internal-sdk-rust` | materialized |
| Flutter | `sdkwork_drive_internal_sdk` | `flutter pub add sdkwork_drive_internal_sdk` | `sdkwork-drive-internal-sdk-flutter` | materialized |

### Dependency SDKs

No dependency SDKs declared (`sdkDependencies: []`).

### Agent And Machine Entrypoints

- [AGENTS.md](AGENTS.md) — agent integration guide
- [sdk-capabilities.json](sdk-capabilities.json) — machine-readable capability index
- [drive-internal-sdk-integration/SKILL.md](skills/drive-internal-sdk-integration/SKILL.md) — integration skill (declared in [skills/README.md](skills/README.md))
- Generated language READMEs: `sdkwork-drive-internal-sdk-typescript/generated/server-openapi/README.md`, `sdkwork-drive-internal-sdk-python/generated/server-openapi/README.md`, `sdkwork-drive-internal-sdk-go/generated/server-openapi/README.md`, `sdkwork-drive-internal-sdk-java/generated/server-openapi/README.md`, `sdkwork-drive-internal-sdk-rust/generated/server-openapi/README.md`, `sdkwork-drive-internal-sdk-flutter/generated/server-openapi/README.md`

### Regenerate And Verify

Run from the repository root:

```bash
node sdks/sdkwork-drive-internal-sdk/bin/generate-sdk.mjs
node ../sdkwork-specs/tools/sync-sdk-docs.mjs --repo .
node ../sdkwork-specs/tools/check-sdk-docs-standard.mjs --repo .
```

### License

`AGPL-3.0-or-later` — see repository [LICENSE](../../LICENSE).
<!-- sdkwork:sdk-docs:end -->
