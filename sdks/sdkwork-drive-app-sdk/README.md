# sdkwork-drive-app-sdk

Domain: drive
Capability: drive
Package type: sdk-family
Status: standardized

This README is the SDKWork module entrypoint for `sdkwork-drive-app-sdk`. The machine-readable component contract is `specs/component.spec.json`; canonical standards are under `../../../sdkwork-specs/`.

## Public API

- `.`

## Required SDK Surface

- `SdkworkDriveAppClient`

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
<!-- sdkwork-docs:hash=3de54797b3e397c2278f9b97d644f366bad0290d7d199af948cf13156980482a template=1 -->
## SDK Capability Reference (Generated)

> Generated from `sdk-manifest.json`, `specs/component.spec.json`, and the family OpenAPI contract by `sdkwork-specs/tools/sync-sdk-docs.mjs`. Do not edit this block by hand; run the sync command after regenerating the SDK.

### Contract

| Fact | Value |
| --- | --- |
| Title | SDKWork Drive App API SDK |
| SDK family | `sdkwork-drive-app-sdk` |
| SDK owner | `sdkwork-drive` |
| API authority | `sdkwork-drive-app-api` |
| Surface | `app-api` |
| API prefix | `/app/v3/api` |
| Protocol | `http-openapi` |
| Auth | dual-token |
| Primary client | `SdkworkDriveAppClient` |
| License | `AGPL-3.0-or-later` |

### Resource Operations

| Resource | Action | HTTP | Auth | Call path | Summary |
| --- | --- | --- | --- | --- | --- |
| `drive.changes` | `list` | `GET /app/v3/api/drive/changes` | dual-token | `drive.changes.list` | - |
| `drive.changes.startPageToken` | `retrieve` | `GET /app/v3/api/drive/changes/start_page_token` | dual-token | `drive.changes.startPageToken.retrieve` | - |
| `drive.changes` | `watch` | `POST /app/v3/api/drive/changes/watch` | dual-token | `drive.changes.watch` | Create a push notification channel for Drive changes |
| `drive.downloadPackages` | `create` | `POST /app/v3/api/drive/download_packages` | dual-token | `drive.downloadPackages.create` | - |
| `drive.downloadPackages.downloadUrls` | `retrieve` | `GET /app/v3/api/drive/download_packages/{packageId}/download_url` | dual-token | `drive.downloadPackages.downloadUrls.retrieve` | - |
| `drive.downloadTokens` | `retrieve` | `GET /app/v3/api/drive/download_tokens/{token}` | dual-token | `drive.downloadTokens.retrieve` | - |
| `drive.downloadUrls` | `create` | `POST /app/v3/api/drive/download_urls` | dual-token | `drive.downloadUrls.create` | - |
| `drive.favorites` | `list` | `GET /app/v3/api/drive/favorites` | dual-token | `drive.favorites.list` | - |
| `drive.favorites` | `check` | `POST /app/v3/api/drive/favorites/check` | dual-token | `drive.favorites.check` | - |
| `drive.nodes.files` | `create` | `POST /app/v3/api/drive/nodes/files` | dual-token | `drive.nodes.files.create` | - |
| `drive.nodes.folders` | `create` | `POST /app/v3/api/drive/nodes/folders` | dual-token | `drive.nodes.folders.create` | - |
| `drive.nodes.shortcuts` | `create` | `POST /app/v3/api/drive/nodes/shortcuts` | dual-token | `drive.nodes.shortcuts.create` | Create a shortcut node |
| `drive.nodes` | `retrieve` | `GET /app/v3/api/drive/nodes/{nodeId}` | dual-token | `drive.nodes.retrieve` | - |
| `drive.nodes` | `update` | `PATCH /app/v3/api/drive/nodes/{nodeId}` | dual-token | `drive.nodes.update` | - |
| `drive.nodes` | `delete` | `DELETE /app/v3/api/drive/nodes/{nodeId}` | dual-token | `drive.nodes.delete` | - |
| `drive.archiveEntries` | `list` | `GET /app/v3/api/drive/nodes/{nodeId}/archive_entries` | dual-token | `drive.archiveEntries.list` | - |
| `drive.archiveEntries` | `extract` | `POST /app/v3/api/drive/nodes/{nodeId}/archive_entries/extract` | dual-token | `drive.archiveEntries.extract` | - |
| `drive.nodes.capabilities` | `list` | `GET /app/v3/api/drive/nodes/{nodeId}/capabilities` | dual-token | `drive.nodes.capabilities.list` | - |
| `drive.comments` | `list` | `GET /app/v3/api/drive/nodes/{nodeId}/comments` | dual-token | `drive.comments.list` | - |
| `drive.comments` | `create` | `POST /app/v3/api/drive/nodes/{nodeId}/comments` | dual-token | `drive.comments.create` | - |
| `drive.comments` | `retrieve` | `GET /app/v3/api/drive/nodes/{nodeId}/comments/{commentId}` | dual-token | `drive.comments.retrieve` | - |
| `drive.comments` | `update` | `PATCH /app/v3/api/drive/nodes/{nodeId}/comments/{commentId}` | dual-token | `drive.comments.update` | - |
| `drive.comments` | `delete` | `DELETE /app/v3/api/drive/nodes/{nodeId}/comments/{commentId}` | dual-token | `drive.comments.delete` | - |
| `drive.commentReplies` | `list` | `GET /app/v3/api/drive/nodes/{nodeId}/comments/{commentId}/replies` | dual-token | `drive.commentReplies.list` | - |
| `drive.commentReplies` | `create` | `POST /app/v3/api/drive/nodes/{nodeId}/comments/{commentId}/replies` | dual-token | `drive.commentReplies.create` | - |
| `drive.commentReplies` | `retrieve` | `GET /app/v3/api/drive/nodes/{nodeId}/comments/{commentId}/replies/{replyId}` | dual-token | `drive.commentReplies.retrieve` | - |
| `drive.commentReplies` | `update` | `PATCH /app/v3/api/drive/nodes/{nodeId}/comments/{commentId}/replies/{replyId}` | dual-token | `drive.commentReplies.update` | - |
| `drive.commentReplies` | `delete` | `DELETE /app/v3/api/drive/nodes/{nodeId}/comments/{commentId}/replies/{replyId}` | dual-token | `drive.commentReplies.delete` | - |
| `drive.nodes.content` | `retrieve` | `GET /app/v3/api/drive/nodes/{nodeId}/content` | dual-token | `drive.nodes.content.retrieve` | Read active Drive node content on the same origin |
| `drive.nodes` | `copy` | `POST /app/v3/api/drive/nodes/{nodeId}/copy` | dual-token | `drive.nodes.copy` | - |
| `drive.downloadGrants` | `create` | `POST /app/v3/api/drive/nodes/{nodeId}/download_grants` | dual-token | `drive.downloadGrants.create` | - |
| `drive.nodes.downloadUrls` | `retrieve` | `GET /app/v3/api/drive/nodes/{nodeId}/download_url` | dual-token | `drive.nodes.downloadUrls.retrieve` | - |
| `drive.favorites` | `update` | `PUT /app/v3/api/drive/nodes/{nodeId}/favorite` | dual-token | `drive.favorites.update` | - |
| `drive.favorites` | `delete` | `DELETE /app/v3/api/drive/nodes/{nodeId}/favorite` | dual-token | `drive.favorites.delete` | - |
| `drive.nodeLabels` | `list` | `GET /app/v3/api/drive/nodes/{nodeId}/labels` | dual-token | `drive.nodeLabels.list` | List labels applied to a node |
| `drive.nodeLabels` | `update` | `PUT /app/v3/api/drive/nodes/{nodeId}/labels/{labelId}` | dual-token | `drive.nodeLabels.update` | Apply a label to a node |
| `drive.nodeLabels` | `delete` | `DELETE /app/v3/api/drive/nodes/{nodeId}/labels/{labelId}` | dual-token | `drive.nodeLabels.delete` | Remove a label from a node |
| `drive.nodes` | `move` | `POST /app/v3/api/drive/nodes/{nodeId}/move` | dual-token | `drive.nodes.move` | - |
| `drive.nodes.path` | `retrieve` | `GET /app/v3/api/drive/nodes/{nodeId}/path` | dual-token | `drive.nodes.path.retrieve` | - |
| `drive.permissions` | `list` | `GET /app/v3/api/drive/nodes/{nodeId}/permissions` | dual-token | `drive.permissions.list` | - |
| `drive.permissions` | `create` | `POST /app/v3/api/drive/nodes/{nodeId}/permissions` | dual-token | `drive.permissions.create` | - |
| `drive.permissions.effective` | `list` | `GET /app/v3/api/drive/nodes/{nodeId}/permissions/effective` | dual-token | `drive.permissions.effective.list` | - |
| `drive.permissions` | `retrieve` | `GET /app/v3/api/drive/nodes/{nodeId}/permissions/{permissionId}` | dual-token | `drive.permissions.retrieve` | - |
| `drive.permissions` | `update` | `PATCH /app/v3/api/drive/nodes/{nodeId}/permissions/{permissionId}` | dual-token | `drive.permissions.update` | - |
| `drive.permissions` | `delete` | `DELETE /app/v3/api/drive/nodes/{nodeId}/permissions/{permissionId}` | dual-token | `drive.permissions.delete` | - |
| `drive.nodeProperties` | `list` | `GET /app/v3/api/drive/nodes/{nodeId}/properties` | dual-token | `drive.nodeProperties.list` | List node custom properties |
| `drive.nodeProperties` | `update` | `PUT /app/v3/api/drive/nodes/{nodeId}/properties/{propertyKey}` | dual-token | `drive.nodeProperties.update` | Create or update a node custom property |
| `drive.nodeProperties` | `delete` | `DELETE /app/v3/api/drive/nodes/{nodeId}/properties/{propertyKey}` | dual-token | `drive.nodeProperties.delete` | Delete a node custom property |
| `drive.shareLinks` | `list` | `GET /app/v3/api/drive/nodes/{nodeId}/share_links` | dual-token | `drive.shareLinks.list` | - |
| `drive.shareLinks` | `create` | `POST /app/v3/api/drive/nodes/{nodeId}/share_links` | dual-token | `drive.shareLinks.create` | - |
| `drive.trash` | `create` | `POST /app/v3/api/drive/nodes/{nodeId}/trash` | dual-token | `drive.trash.create` | - |
| `drive.versions` | `list` | `GET /app/v3/api/drive/nodes/{nodeId}/versions` | dual-token | `drive.versions.list` | - |
| `drive.versions` | `retrieve` | `GET /app/v3/api/drive/nodes/{nodeId}/versions/{versionId}` | dual-token | `drive.versions.retrieve` | - |
| `drive.versions` | `delete` | `DELETE /app/v3/api/drive/nodes/{nodeId}/versions/{versionId}` | dual-token | `drive.versions.delete` | - |
| `drive.versions` | `restore` | `POST /app/v3/api/drive/nodes/{nodeId}/versions/{versionId}/restore` | dual-token | `drive.versions.restore` | - |
| `drive.nodes` | `watch` | `POST /app/v3/api/drive/nodes/{nodeId}/watch` | dual-token | `drive.nodes.watch` | Create a push notification channel for a Drive node |
| `drive.propertyNodes` | `list` | `GET /app/v3/api/drive/properties/{propertyKey}/nodes` | dual-token | `drive.propertyNodes.list` | List nodes carrying an app_public property |
| `drive.quotas` | `retrieve` | `GET /app/v3/api/drive/quotas/summary` | dual-token | `drive.quotas.retrieve` | - |
| `drive.recent` | `list` | `GET /app/v3/api/drive/recent` | dual-token | `drive.recent.list` | - |
| `drive.sandboxes` | `list` | `GET /app/v3/api/drive/sandboxes` | dual-token | `drive.sandboxes.list` | Lists only sandbox volumes explicitly authorized for the authenticated effective principal set. Physical paths and provider configuration are never returned. |
| `drive.sandboxDirectories` | `create` | `POST /app/v3/api/drive/sandboxes/{sandboxId}/directories` | dual-token | `drive.sandboxDirectories.create` | Creates a directory below a sandbox-relative logical path after resolving effective full access and lifecycle policy. |
| `drive.sandboxEntries` | `list` | `GET /app/v3/api/drive/sandboxes/{sandboxId}/entries` | dual-token | `drive.sandboxEntries.list` | Lists one cursor page of direct children below a sandbox-relative logical directory. This file-system browsing operation has a documented page-size exception... |
| `drive.sandboxEntries` | `update` | `PATCH /app/v3/api/drive/sandboxes/{sandboxId}/entries/{entryId}` | dual-token | `drive.sandboxEntries.update` | Renames or moves one sandbox entry after validating opaque entry identity and a strong If-Match revision. |
| `drive.sandboxEntries` | `purge` | `POST /app/v3/api/drive/sandboxes/{sandboxId}/entries/{entryId}/purge` | dual-token | `drive.sandboxEntries.purge` | Permanently deletes one file or directory. Non-empty directory deletion requires recursive=true explicitly. |
| `drive.sandboxFiles` | `create` | `POST /app/v3/api/drive/sandboxes/{sandboxId}/files` | dual-token | `drive.sandboxFiles.create` | Atomically creates a bounded file below a canonical sandbox-relative logical directory. Physical provider paths are never accepted or returned. |
| `drive.sandboxFileContents` | `retrieve` | `GET /app/v3/api/drive/sandboxes/{sandboxId}/files/{entryId}/content` | dual-token | `drive.sandboxFileContents.retrieve` | Reads one bounded file by opaque entry identity plus its canonical sandbox-relative logical path, encoded as UTF-8 or base64. |
| `drive.sandboxFileContents` | `update` | `PUT /app/v3/api/drive/sandboxes/{sandboxId}/files/{entryId}/content` | dual-token | `drive.sandboxFileContents.update` | Atomically replaces one bounded file after validating opaque entry identity and a strong If-Match revision. |
| `drive.search` | `list` | `GET /app/v3/api/drive/search` | dual-token | `drive.search.list` | - |
| `drive.shareLinks` | `retrieve` | `GET /app/v3/api/drive/share_links/{shareLinkId}` | dual-token | `drive.shareLinks.retrieve` | - |
| `drive.shareLinks` | `update` | `PATCH /app/v3/api/drive/share_links/{shareLinkId}` | dual-token | `drive.shareLinks.update` | - |
| `drive.shareLinks` | `delete` | `DELETE /app/v3/api/drive/share_links/{shareLinkId}` | dual-token | `drive.shareLinks.delete` | - |
| `drive.shareLinks` | `claim` | `POST /app/v3/api/drive/share_links/{token}/claim` | dual-token | `drive.shareLinks.claim` | - |
| `drive.sharedWithMe` | `list` | `GET /app/v3/api/drive/shared_with_me` | dual-token | `drive.sharedWithMe.list` | - |
| `drive.spaces` | `list` | `GET /app/v3/api/drive/spaces` | dual-token | `drive.spaces.list` | - |
| `drive.spaces` | `create` | `POST /app/v3/api/drive/spaces` | dual-token | `drive.spaces.create` | - |
| `drive.spaces` | `retrieve` | `GET /app/v3/api/drive/spaces/{spaceId}` | dual-token | `drive.spaces.retrieve` | - |
| `drive.spaces` | `update` | `PATCH /app/v3/api/drive/spaces/{spaceId}` | dual-token | `drive.spaces.update` | - |
| `drive.spaces` | `delete` | `DELETE /app/v3/api/drive/spaces/{spaceId}` | dual-token | `drive.spaces.delete` | - |
| `drive.moveDestinations` | `list` | `GET /app/v3/api/drive/spaces/{spaceId}/move_destinations` | dual-token | `drive.moveDestinations.list` | - |
| `drive.nodes` | `list` | `GET /app/v3/api/drive/spaces/{spaceId}/nodes` | dual-token | `drive.nodes.list` | - |
| `drive.websiteRoots` | `list` | `GET /app/v3/api/drive/spaces/{spaceId}/website_roots` | dual-token | `drive.websiteRoots.list` | - |
| `drive.websiteRoots` | `create` | `POST /app/v3/api/drive/spaces/{spaceId}/website_roots` | dual-token | `drive.websiteRoots.create` | - |
| `drive.trash` | `list` | `GET /app/v3/api/drive/trash` | dual-token | `drive.trash.list` | - |
| `drive.trash` | `empty` | `POST /app/v3/api/drive/trash/empty` | dual-token | `drive.trash.empty` | - |
| `drive.trash` | `restore` | `POST /app/v3/api/drive/trash/{nodeId}/restore` | dual-token | `drive.trash.restore` | - |
| `drive.uploadSessions` | `create` | `POST /app/v3/api/drive/upload_sessions` | dual-token | `drive.uploadSessions.create` | - |
| `drive.uploadSessions` | `retrieve` | `GET /app/v3/api/drive/upload_sessions/{uploadSessionId}` | dual-token | `drive.uploadSessions.retrieve` | - |
| `drive.uploadSessions` | `abort` | `POST /app/v3/api/drive/upload_sessions/{uploadSessionId}/abort` | dual-token | `drive.uploadSessions.abort` | - |
| `drive.uploadSessions` | `complete` | `POST /app/v3/api/drive/upload_sessions/{uploadSessionId}/complete` | dual-token | `drive.uploadSessions.complete` | - |
| `drive.uploadSessions.parts` | `update` | `PUT /app/v3/api/drive/upload_sessions/{uploadSessionId}/parts/{partNo}` | dual-token | `drive.uploadSessions.parts.update` | - |
| `drive.uploader.uploads` | `create` | `POST /app/v3/api/drive/uploader/uploads` | dual-token | `drive.uploader.uploads.create` | - |
| `drive.uploader.uploads.parts` | `update` | `PUT /app/v3/api/drive/uploader/uploads/{uploadItemId}/parts/{partNo}` | dual-token | `drive.uploader.uploads.parts.update` | - |
| `drive.watchChannels` | `list` | `GET /app/v3/api/drive/watch_channels` | dual-token | `drive.watchChannels.list` | List Drive watch channels |
| `drive.watchChannels` | `retrieve` | `GET /app/v3/api/drive/watch_channels/{channelId}` | dual-token | `drive.watchChannels.retrieve` | Get a Drive watch channel |
| `drive.watchChannels` | `stop` | `POST /app/v3/api/drive/watch_channels/{channelId}/stop` | dual-token | `drive.watchChannels.stop` | Stop a Drive watch channel |
| `drive.websiteRoots` | `retrieve` | `GET /app/v3/api/drive/website_roots/{rootUuid}` | dual-token | `drive.websiteRoots.retrieve` | - |
| `drive.websiteRoots.generations` | `activate` | `POST /app/v3/api/drive/website_roots/{rootUuid}/generations/{generation}/activate` | dual-token | `drive.websiteRoots.generations.activate` | Activate a retained website generation as a new logical generation |
| `drive.websiteRoots.syncs` | `create` | `POST /app/v3/api/drive/website_roots/{rootUuid}/syncs` | dual-token | `drive.websiteRoots.syncs.create` | Create an isolated atomic website synchronization |
| `drive.websiteRoots.syncs` | `retrieve` | `GET /app/v3/api/drive/website_roots/{rootUuid}/syncs/{syncId}` | dual-token | `drive.websiteRoots.syncs.retrieve` | Retrieve an atomic website synchronization |
| `drive.websiteRoots.syncs` | `abort` | `POST /app/v3/api/drive/website_roots/{rootUuid}/syncs/{syncId}/abort` | dual-token | `drive.websiteRoots.syncs.abort` | Abort an unactivated website synchronization |
| `drive.websiteRoots.syncs` | `finalize` | `POST /app/v3/api/drive/website_roots/{rootUuid}/syncs/{syncId}/finalize` | dual-token | `drive.websiteRoots.syncs.finalize` | Validate and atomically activate a complete website tree |
| `drive.scanUpload.config` | `retrieve` | `GET /app/v3/api/drive/scan_upload/config` | dual-token | `drive.scanUpload.config.retrieve` | - |
| `drive.uploads` | `list` | `GET /app/v3/api/drive/uploads` | dual-token | `drive.uploads.list` | - |
| `drive.uploads.usage` | `retrieve` | `GET /app/v3/api/drive/uploads/usage` | dual-token | `drive.uploads.usage.retrieve` | - |

### Language Packages

| Language | Package | Install | Workspace | Status |
| --- | --- | --- | --- | --- |
| TypeScript | `@sdkwork/drive-app-sdk` | `npm install @sdkwork/drive-app-sdk` | `sdkwork-drive-app-sdk-typescript` | materialized |
| Python | `sdkwork-drive-app-sdk` | `pip install sdkwork-drive-app-sdk` | `sdkwork-drive-app-sdk-python` | materialized |
| Go | `github.com/sdkwork/sdkwork-drive-app-sdk` | `go get github.com/sdkwork/sdkwork-drive-app-sdk` | `sdkwork-drive-app-sdk-go` | materialized |
| Java | `com.sdkwork:sdkwork-drive-app-sdk` | `mvn dependency:get -Dartifact=com.sdkwork:sdkwork-drive-app-sdk:LATEST` | `sdkwork-drive-app-sdk-java` | materialized |
| Rust | `sdkwork-drive-app-sdk` | `cargo add sdkwork-drive-app-sdk` | `sdkwork-drive-app-sdk-rust` | materialized |
| Flutter | `sdkwork_drive_app_sdk` | `flutter pub add sdkwork_drive_app_sdk` | `sdkwork-drive-app-sdk-flutter` | materialized |

### Dependency SDKs

| Dependency workspace | Role | API authority | API prefix | Packages |
| --- | --- | --- | --- | --- |
| `sdkwork-iam-app-sdk` | appbase-app-capability | `sdkwork-iam-app-api` | `/app/v3/api` | go: github.com/sdkwork/sdkwork-iam-app-sdk; java: com.sdkwork:sdkwork-iam-app-sdk; python: sdkwork-iam-app-sdk; rust: sdkwork-iam-app-sdk; typescript: @sdkwo... |

### Agent And Machine Entrypoints

- [AGENTS.md](AGENTS.md) — agent integration guide
- [sdk-capabilities.json](sdk-capabilities.json) — machine-readable capability index
- [drive-app-sdk-integration/SKILL.md](skills/drive-app-sdk-integration/SKILL.md) — integration skill (declared in [skills/README.md](skills/README.md))
- Generated language READMEs: `sdkwork-drive-app-sdk-typescript/generated/server-openapi/README.md`, `sdkwork-drive-app-sdk-python/generated/server-openapi/README.md`, `sdkwork-drive-app-sdk-go/generated/server-openapi/README.md`, `sdkwork-drive-app-sdk-java/generated/server-openapi/README.md`, `sdkwork-drive-app-sdk-rust/generated/server-openapi/README.md`, `sdkwork-drive-app-sdk-flutter/generated/server-openapi/README.md`

### Regenerate And Verify

Run from the repository root:

```bash
node sdks/sdkwork-drive-app-sdk/bin/generate-sdk.mjs
node ../sdkwork-specs/tools/sync-sdk-docs.mjs --repo .
node ../sdkwork-specs/tools/check-sdk-docs-standard.mjs --repo .
```

### License

`AGPL-3.0-or-later` — see repository [LICENSE](../../LICENSE).
<!-- sdkwork:sdk-docs:end -->
