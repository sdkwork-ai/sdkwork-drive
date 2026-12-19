# Request Contract

Owner: `sdkwork-drive`

Authority: the repository's application API and generated `@sdkwork/drive-app-sdk` operations.
This reference records only this skill's binding.

## Operation

| Operation | Use | Side effect |
|---|---|---|
| `search.list` | Search accessible Drive nodes by query and optional space | None |

No idempotency key is used and the script sends no protocol-level idempotency key.

## Script Input

`node scripts/run.mjs` reads one JSON object on standard input. Unknown fields are rejected.

| Field | Required | Mapping |
|---|---|---|
| `query` | yes | Non-empty string -> `input.query.q`. |
| `spaceId` | no | Non-empty string -> `input.query.spaceId`. Omit to search across accessible spaces. |
| `pageSize` | no | Integer from 1 to 200, default 50 -> `input.query.pageSize` as the generated string value. The effective page size is the smaller of this value and `limit`, so a page cannot over-return the requested bound. |
| `limit` | no | Integer from 1 to 200, default 20. It bounds the number of returned nodes across pages; it is not sent to the API. |

The script calls `search.list` with `input.query {q, spaceId?, pageSize, cursor}`. It follows the
returned `pageInfo.nextCursor` while `hasMore` is true and more results are needed for `limit`.
It never sets more than one page size on a single request. A repeated or missing cursor stops with
a typed `drive.invalid_search_response` failure rather than looping.

Example:

```json
{
  "query": "quarterly report",
  "spaceId": "space-123",
  "limit": 20
}
```

## Result

Success returns `items`, `returned`, `limit`, `complete`, and `incompletePage`. Each item keeps only
the metadata useful to identify a file: `id`, `spaceId`, `parentNodeId`, `nodeType`, `nodeName`,
`lifecycleStatus`, `version`, `contentType`, `contentTypeGroup`, `contentLength`, `fileExtension`,
`createdAt`, and `updatedAt`, when present. Internal tenant identifiers are omitted.

`complete` is true only when the search returned no more pages within the requested limit and every
returned page was complete. If the limit is reached while the service reports more pages, or a
page reports `incompletePage: true`, `complete` is false and the report must not claim that the
list contains all matches. A zero-item `ok` result means no accessible node matched; it is not an
authorization clue.

## Outcomes

The script forwards non-`ok` statuses. `auth-required`, `consent-required`, `context-required`,
`grant-invalid`, `permission-denied`, and `insufficient-balance` stop and belong to the runtime's
existing session, consent, or billing flow. `invalid-input` means to correct the contract fields.
`unavailable` may be retried only as the protocol and `error.retryable` allow; this read has no
create side effect.
