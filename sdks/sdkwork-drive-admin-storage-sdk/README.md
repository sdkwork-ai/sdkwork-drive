# sdkwork-drive-admin-storage-sdk

Domain: drive
Capability: drive-storage-admin
Package type: sdk-family
Status: standardized

This README is the SDKWork module entrypoint for `sdkwork-drive-admin-storage-sdk`. The machine-readable component contract is `specs/component.spec.json`; canonical standards are under `../../../sdkwork-specs/`.

## Public API

- `.`

## Required SDK Surface

- `SdkworkCustomClient`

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
<!-- sdkwork-docs:hash=90a7ea6b71abf69d382e20205d0ad28d62ad634183a43d042761628a6692deda template=1 -->
## SDK Capability Reference (Generated)

> Generated from `sdk-manifest.json`, `specs/component.spec.json`, and the family OpenAPI contract by `sdkwork-specs/tools/sync-sdk-docs.mjs`. Do not edit this block by hand; run the sync command after regenerating the SDK.

### Contract

| Fact | Value |
| --- | --- |
| Title | SDKWork Drive Admin Storage API SDK |
| SDK family | `sdkwork-drive-admin-storage-sdk` |
| SDK owner | `sdkwork-drive` |
| API authority | `sdkwork-drive.admin.storage` |
| Surface | `backend-api` |
| API prefix | `/backend/v3/api` |
| Protocol | `http-openapi` |
| Auth | dual-token |
| Primary client | `SdkworkCustomClient` |
| License | `AGPL-3.0-or-later` |

### Resource Operations

| Resource | Action | HTTP | Auth | Call path | Summary |
| --- | --- | --- | --- | --- | --- |
| `storageAdmin.storageProviderBindings.default` | `retrieve` | `GET /backend/v3/api/drive/storage/bindings/default` | dual-token | `storageAdmin.storageProviderBindings.default.retrieve` | - |
| `storageAdmin.storageProviderBindings.default` | `update` | `PUT /backend/v3/api/drive/storage/bindings/default` | dual-token | `storageAdmin.storageProviderBindings.default.update` | - |
| `storageAdmin.storageProviderBindings.default` | `delete` | `DELETE /backend/v3/api/drive/storage/bindings/default` | dual-token | `storageAdmin.storageProviderBindings.default.delete` | Delete a Drive default storage provider binding |
| `storageAdmin.storageProviders` | `list` | `GET /backend/v3/api/drive/storage/providers` | dual-token | `storageAdmin.storageProviders.list` | List storage provider configurations. Supports cursor pagination (`page_size`, `cursor`); every filter is applied before the cursor window is selected, so `p... |
| `storageAdmin.storageProviders` | `create` | `POST /backend/v3/api/drive/storage/providers` | dual-token | `storageAdmin.storageProviders.create` | - |
| `storageAdmin.storageProviders` | `retrieve` | `GET /backend/v3/api/drive/storage/providers/{providerId}` | dual-token | `storageAdmin.storageProviders.retrieve` | - |
| `storageAdmin.storageProviders` | `update` | `PATCH /backend/v3/api/drive/storage/providers/{providerId}` | dual-token | `storageAdmin.storageProviders.update` | - |
| `storageAdmin.storageProviders` | `delete` | `DELETE /backend/v3/api/drive/storage/providers/{providerId}` | dual-token | `storageAdmin.storageProviders.delete` | - |
| `storageAdmin.storageProviders` | `activate` | `POST /backend/v3/api/drive/storage/providers/{providerId}/activate` | dual-token | `storageAdmin.storageProviders.activate` | - |
| `storageAdmin.storageProviders.capabilities` | `list` | `GET /backend/v3/api/drive/storage/providers/{providerId}/capabilities` | dual-token | `storageAdmin.storageProviders.capabilities.list` | - |
| `storageAdmin.storageProviders.credentials` | `rotate` | `POST /backend/v3/api/drive/storage/providers/{providerId}/credentials/rotate` | dual-token | `storageAdmin.storageProviders.credentials.rotate` | - |
| `storageAdmin.storageProviders` | `deactivate` | `POST /backend/v3/api/drive/storage/providers/{providerId}/deactivate` | dual-token | `storageAdmin.storageProviders.deactivate` | - |
| `storageAdmin.storageProviders` | `test` | `POST /backend/v3/api/drive/storage/providers/{providerId}/test` | dual-token | `storageAdmin.storageProviders.test` | - |
| `storageAdmin.storageProviders.bucket` | `retrieve` | `GET /backend/v3/api/drive/storage/providers/{providerId}/bucket` | dual-token | `storageAdmin.storageProviders.bucket.retrieve` | - |
| `storageAdmin.storageProviders.bucket` | `update` | `PUT /backend/v3/api/drive/storage/providers/{providerId}/bucket` | dual-token | `storageAdmin.storageProviders.bucket.update` | Initialize storage bucket |
| `storageAdmin.storageProviders.bucket` | `delete` | `DELETE /backend/v3/api/drive/storage/providers/{providerId}/bucket` | dual-token | `storageAdmin.storageProviders.bucket.delete` | - |
| `storageAdmin.storageProviders.objects` | `list` | `GET /backend/v3/api/drive/storage/providers/{providerId}/objects` | dual-token | `storageAdmin.storageProviders.objects.list` | - |
| `storageAdmin.storageProviders.objects` | `retrieve` | `GET /backend/v3/api/drive/storage/providers/{providerId}/objects/{objectKey}` | dual-token | `storageAdmin.storageProviders.objects.retrieve` | - |
| `storageAdmin.storageProviders.objects` | `delete` | `DELETE /backend/v3/api/drive/storage/providers/{providerId}/objects/{objectKey}` | dual-token | `storageAdmin.storageProviders.objects.delete` | - |
| `storageAdmin.storageProviders.objects` | `copy` | `POST /backend/v3/api/drive/storage/providers/{providerId}/objects/copy` | dual-token | `storageAdmin.storageProviders.objects.copy` | - |
| `storageAdmin.storageProviders.objects.multipartUpload` | `create` | `POST /backend/v3/api/drive/storage/providers/{providerId}/objects/multipart-uploads` | dual-token | `storageAdmin.storageProviders.objects.multipartUpload.create` | Start a provider object multipart upload |
| `storageAdmin.storageProviders.objects.multipartUpload.parts` | `presign` | `POST /backend/v3/api/drive/storage/providers/{providerId}/objects/multipart-uploads/parts` | dual-token | `storageAdmin.storageProviders.objects.multipartUpload.parts.presign` | Presign provider object upload parts |
| `storageAdmin.storageProviders.objects.multipartUpload` | `complete` | `POST /backend/v3/api/drive/storage/providers/{providerId}/objects/multipart-uploads/complete` | dual-token | `storageAdmin.storageProviders.objects.multipartUpload.complete` | Complete a provider object multipart upload |
| `storageAdmin.storageProviders.objects.multipartUpload` | `abort` | `POST /backend/v3/api/drive/storage/providers/{providerId}/objects/multipart-uploads/abort` | dual-token | `storageAdmin.storageProviders.objects.multipartUpload.abort` | Abort a provider object multipart upload |
| `storageAdmin.storageProviders.bucket.cors` | `retrieve` | `GET /backend/v3/api/drive/storage/providers/{providerId}/bucket/cors` | dual-token | `storageAdmin.storageProviders.bucket.cors.retrieve` | Read a bucket CORS configuration |
| `storageAdmin.storageProviders.bucket.cors` | `update` | `PUT /backend/v3/api/drive/storage/providers/{providerId}/bucket/cors` | dual-token | `storageAdmin.storageProviders.bucket.cors.update` | Replace a bucket CORS configuration |
| `storageAdmin.storageProviders.buckets` | `list` | `GET /backend/v3/api/drive/storage/providers/{providerId}/buckets` | dual-token | `storageAdmin.storageProviders.buckets.list` | List buckets visible to a Drive storage provider account |
| `storageAdmin.storageProviderBindings` | `list` | `GET /backend/v3/api/drive/storage/bindings` | dual-token | `storageAdmin.storageProviderBindings.list` | List Drive storage provider bindings |
| `storageAdmin.storageProviderKinds` | `list` | `GET /backend/v3/api/drive/storage/provider-kinds` | dual-token | `storageAdmin.storageProviderKinds.list` | - |
| `storageAdmin.storageProviderKinds` | `create` | `POST /backend/v3/api/drive/storage/provider-kinds` | dual-token | `storageAdmin.storageProviderKinds.create` | - |
| `storageAdmin.storageProviderKinds` | `update` | `PATCH /backend/v3/api/drive/storage/provider-kinds/{providerKind}` | dual-token | `storageAdmin.storageProviderKinds.update` | - |
| `storageAdmin.storageProviders.objects.content` | `retrieve` | `GET /backend/v3/api/drive/storage/providers/{providerId}/object-contents/{objectKey}` | dual-token | `storageAdmin.storageProviders.objects.content.retrieve` | Retrieve provider object content |
| `storageAdmin.storageProviders.objects.content` | `update` | `PUT /backend/v3/api/drive/storage/providers/{providerId}/object-contents/{objectKey}` | dual-token | `storageAdmin.storageProviders.objects.content.update` | Write provider object content |
| `storageAdmin.storageProviderAccounts` | `list` | `GET /backend/v3/api/drive/storage/provider-accounts` | dual-token | `storageAdmin.storageProviderAccounts.list` | - |
| `storageAdmin.storageProviderAccounts` | `create` | `POST /backend/v3/api/drive/storage/provider-accounts` | dual-token | `storageAdmin.storageProviderAccounts.create` | - |
| `storageAdmin.storageProviderAccountDefaults` | `create` | `POST /backend/v3/api/drive/storage/provider-account-defaults` | dual-token | `storageAdmin.storageProviderAccountDefaults.create` | - |
| `storageAdmin.storageOverview` | `retrieve` | `GET /backend/v3/api/drive/storage/overview` | dual-token | `storageAdmin.storageOverview.retrieve` | Retrieve the Drive storage overview |
| `storageAdmin.storageMigrations` | `list` | `GET /backend/v3/api/drive/storage/migrations` | dual-token | `storageAdmin.storageMigrations.list` | - |
| `storageAdmin.storageMigrations` | `create` | `POST /backend/v3/api/drive/storage/migrations` | dual-token | `storageAdmin.storageMigrations.create` | - |
| `storageAdmin.storageMigrations` | `retrieve` | `GET /backend/v3/api/drive/storage/migrations/{migrationId}` | dual-token | `storageAdmin.storageMigrations.retrieve` | - |
| `storageAdmin.storageMigrations` | `run` | `POST /backend/v3/api/drive/storage/migrations/{migrationId}/run` | dual-token | `storageAdmin.storageMigrations.run` | - |
| `storageAdmin.storageMigrations.items` | `list` | `GET /backend/v3/api/drive/storage/migrations/{migrationId}/items` | dual-token | `storageAdmin.storageMigrations.items.list` | - |
| `storageAdmin.storageMigrations` | `cancel` | `POST /backend/v3/api/drive/storage/migrations/{migrationId}/cancel` | dual-token | `storageAdmin.storageMigrations.cancel` | - |
| `storageAdmin.storageLogicalBuckets` | `list` | `GET /backend/v3/api/drive/storage/logical-buckets` | dual-token | `storageAdmin.storageLogicalBuckets.list` | List tenant logical storage buckets |
| `storageAdmin.storageLogicalBuckets` | `update` | `PUT /backend/v3/api/drive/storage/logical-buckets/{logicalBucketId}` | dual-token | `storageAdmin.storageLogicalBuckets.update` | Update a logical storage bucket |
| `storageAdmin.storageBusinessBindings` | `list` | `GET /backend/v3/api/drive/storage/business-bindings` | dual-token | `storageAdmin.storageBusinessBindings.list` | List business storage bindings |
| `storageAdmin.storageBusinessBindings` | `update` | `PUT /backend/v3/api/drive/storage/business-bindings/{scopeType}/{scopeId}` | dual-token | `storageAdmin.storageBusinessBindings.update` | Assign a business scope to a logical storage bucket |
| `storageAdmin.storageBusinessBindings` | `delete` | `DELETE /backend/v3/api/drive/storage/business-bindings/{scopeType}/{scopeId}` | dual-token | `storageAdmin.storageBusinessBindings.delete` | Clear a business storage binding |
| `storageAdmin.storageProviders` | `initialize` | `POST /backend/v3/api/drive/storage/providers/{providerId}/initialize` | dual-token | `storageAdmin.storageProviders.initialize` | One-click initialize a storage provider |
| `storageAdmin.storageProviders.objects.presignedDownload` | `create` | `POST /backend/v3/api/drive/storage/providers/{providerId}/objects/download-grants` | dual-token | `storageAdmin.storageProviders.objects.presignedDownload.create` | Create a presigned download grant for a provider object |

### Language Packages

| Language | Package | Install | Workspace | Status |
| --- | --- | --- | --- | --- |
| TypeScript | `@sdkwork/drive-admin-storage-sdk` | `npm install @sdkwork/drive-admin-storage-sdk` | `sdkwork-drive-admin-storage-sdk-typescript` | materialized |
| Python | `sdkwork-drive-admin-storage-sdk` | `pip install sdkwork-drive-admin-storage-sdk` | `sdkwork-drive-admin-storage-sdk-python` | materialized |
| Go | `github.com/sdkwork/sdkwork-drive-admin-storage-sdk` | `go get github.com/sdkwork/sdkwork-drive-admin-storage-sdk` | `sdkwork-drive-admin-storage-sdk-go` | materialized |
| Java | `com.sdkwork:sdkwork-drive-admin-storage-sdk` | `mvn dependency:get -Dartifact=com.sdkwork:sdkwork-drive-admin-storage-sdk:LATEST` | `sdkwork-drive-admin-storage-sdk-java` | materialized |
| Rust | `sdkwork-drive-admin-storage-sdk` | `cargo add sdkwork-drive-admin-storage-sdk` | `sdkwork-drive-admin-storage-sdk-rust` | materialized |
| Flutter | `sdkwork_drive_admin_storage_sdk` | `flutter pub add sdkwork_drive_admin_storage_sdk` | `sdkwork-drive-admin-storage-sdk-flutter` | materialized |

### Dependency SDKs

| Dependency workspace | Role | API authority | API prefix | Packages |
| --- | --- | --- | --- | --- |
| `sdkwork-iam-backend-sdk` | appbase-backend-management-capability | `sdkwork-iam-backend-api` | `/backend/v3/api` | go: github.com/sdkwork/sdkwork-iam-backend-sdk; java: com.sdkwork:sdkwork-iam-backend-sdk; python: sdkwork-iam-backend-sdk; rust: sdkwork-iam-backend-sdk; ty... |

### Agent And Machine Entrypoints

- [AGENTS.md](AGENTS.md) — agent integration guide
- [sdk-capabilities.json](sdk-capabilities.json) — machine-readable capability index
- [drive-admin-storage-sdk-integration/SKILL.md](skills/drive-admin-storage-sdk-integration/SKILL.md) — integration skill (declared in [skills/README.md](skills/README.md))
- Generated language READMEs: `sdkwork-drive-admin-storage-sdk-typescript/generated/server-openapi/README.md`, `sdkwork-drive-admin-storage-sdk-python/generated/server-openapi/README.md`, `sdkwork-drive-admin-storage-sdk-go/generated/server-openapi/README.md`, `sdkwork-drive-admin-storage-sdk-java/generated/server-openapi/README.md`, `sdkwork-drive-admin-storage-sdk-rust/generated/server-openapi/README.md`, `sdkwork-drive-admin-storage-sdk-flutter/generated/server-openapi/README.md`

### Regenerate And Verify

Run from the repository root:

```bash
node sdks/sdkwork-drive-admin-storage-sdk/bin/generate-sdk.mjs
node ../sdkwork-specs/tools/sync-sdk-docs.mjs --repo .
node ../sdkwork-specs/tools/check-sdk-docs-standard.mjs --repo .
```

### License

`AGPL-3.0-or-later` — see repository [LICENSE](../../LICENSE).
<!-- sdkwork:sdk-docs:end -->
