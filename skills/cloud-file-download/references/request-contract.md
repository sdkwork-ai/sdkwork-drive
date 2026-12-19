# Request Contract

Owner: `sdkwork-drive`

Authority: the repository's application API and generated `@sdkwork/drive-app-sdk` operations.
This reference records only this skill's binding.

## Operations

| Operation | Use | Side effect |
|---|---|---|
| `nodes.retrieve` | Verify the node is an active file and read its metadata | None |
| `nodes.downloadUrls.retrieve` | Obtain a temporary download URL for that file | Issues a time-bounded download link; no content is overwritten |

No idempotency key is used. The script does not upload, modify, or delete bytes and never fetches
the returned URL itself.

## Script Input

`node scripts/run.mjs` reads one JSON object on standard input. Unknown fields are rejected.

| Field | Required | Mapping |
|---|---|---|
| `nodeId` | yes | Non-empty file node id -> `input.path.nodeId` for both operations. It is a resource id, not an identity or ACL selector. |
| `ttlSeconds` | no | Integer from 30 to 300 -> `input.query.requestedTtlSeconds` on the download-link call. Omit to accept the service policy. |

Example:

```json
{
  "nodeId": "node-123",
  "ttlSeconds": 120
}
```

## Flow

1. Call `nodes.retrieve` with `input.path.nodeId`. A non-`ok` result is returned unchanged.
2. Require the returned node to have `nodeType: "file"` and `lifecycleStatus: "active"`. A folder,
   shortcut, or inactive node is rejected locally and is not passed to the download-link call.
3. Call `nodes.downloadUrls.retrieve` with `input.path.nodeId` and, when supplied,
   `input.query.requestedTtlSeconds`. The returned `downloadUrl` and `expiresAtEpochMs` must be
   present or the script reports `drive.invalid_download_response`.
4. Return only the metadata below plus the temporary link. No user, tenant, or organization
   identifier is returned.

```json
{
  "file": {
    "id": "<node id>",
    "spaceId": "<space id>",
    "nodeName": "<file name>",
    "nodeType": "file",
    "lifecycleStatus": "active",
    "contentType": "<service value>",
    "contentLength": "<service value>",
    "fileExtension": "<service value>",
    "updatedAt": "<service timestamp>"
  },
  "download": {
    "url": "<temporary download URL>",
    "expiresAtEpochMs": "<service expiry>",
    "method": "<service method>"
  }
}
```

`download.url` is the returned `downloadUrl`. If the service returns a `signedSourceUrl`, it is
kept as `download.fallbackUrl`; it has the same temporary sensitivity. The protocol `ok` only
means the link was issued, not that the user downloaded the bytes.

## Outcomes

Non-`ok` results pass through unchanged. `auth-required`, `consent-required`, `context-required`,
`grant-invalid`, and `permission-denied` stop the operation and belong to the runtime's existing
session or authorization flow. `drive.not_a_file` and `drive.inactive_file` are local
`invalid-input` outcomes for a located node that cannot be downloaded. `not-found` means the file
is unavailable in the caller's authorized scope; do not retry with another account or guess an id.

The temporary link is credential-like material. The script never writes it to files or logs, and a
caller must not put it in a skill package, persistent artifact, or another user's conversation.
