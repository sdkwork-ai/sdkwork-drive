---
name: cloud-file-search
description: "Use when the user asks to find files or folders in cloud storage by name, text, or a Drive space."
owner: "sdkwork-drive"
module: "sdkwork-drive"
standards: AGENT_SKILLS_SPEC.md, SKILL_CAPABILITY_PROTOCOL_SPEC.md, PRIVACY_SPEC.md
---

# Cloud File Search

Find accessible Drive nodes through the `sdkwork-drive` application API. The skill searches by the
user's query within the requested space when supplied, follows returned pages up to the requested
result bound, and reports only returned node metadata.

## When to use

Use this skill when the user asks:

- where a file or folder is stored in their accessible cloud drive;
- to find files with a name or text matching a query, optionally inside one space;
- for a file id that can be passed to `cloud-file-download`.

Do not use this skill for:

- opening, modifying, moving, deleting, or downloading a file;
- searching another user's Drive or a space the user has not selected;
- searching the web or a knowledge base.

## Inputs

- A non-empty search query.
- Optional Drive space id when the user fixed a space.
- Optional result limit and page size. Defaults are a bounded result set, not a claim about the
  total number of matches.
- `references/request-contract.md` for the exact JSON input, operation binding, pagination, and
  returned node shape.
- `scripts/run.mjs` to search.
- A runtime capability bridge exposed as `sdkwork-capability` or named by
  `SDKWORK_CAPABILITY_BIN`.

## Workflow

1. Build the search input described in `references/request-contract.md` from the user's query and
   any fixed space. Do not invent a space id.
2. Run `node scripts/run.mjs` with one JSON object on standard input. It calls `search.list` and
   follows `pageInfo.nextCursor` until the requested limit or the end of accessible results.
3. On `ok`, report matching names, node types, parent or space when returned, and ids. Distinguish
   files from folders. The `complete` flag is false when the requested limit or a service scan
   budget stopped further results; never present a bounded list as all matches.
4. On a non-`ok` status, stop and report the typed outcome. Sign-in, context, permission, and grant
   outcomes belong to the runtime's existing flow.
5. The user chooses a file id for a later operation. This skill does not change access or content.

## Rules

- Follow `SKILL_CAPABILITY_PROTOCOL_SPEC.md`: call only `search.list` through the runtime capability
  bridge. No login, token, raw HTTP, account, or payer handling belongs here.
- Search only with the caller's verified session and contract-defined query fields. Do not send a
  user, tenant, organization, or ACL override.
- Query text may contain personal data. Send only what the task needs, and do not persist the
  query, result list, or private file names into repository artifacts, per `PRIVACY_SPEC.md`.
- Do not infer file content from its name. A hit is metadata, not proof of content, permission to
  download, or an invitation to open it. Use `cloud-file-download` only when the user asks to get a
  download link for an existing file.
- Do not claim completeness when `result.complete` is false or the requested limit was reached.

## Verification

Repository maintenance, from the repository root:

```bash
node ../sdkwork-specs/tools/check-agent-skills.mjs --root .
```

A completed search satisfies all of these:

- the response has a matching `protocolVersion` and `requestId`;
- `status` is `ok` and every reported node comes from `result.items`;
- the reported `complete` state reflects whether the service had more results or a page was
  incomplete;
- no result reports a node outside the selected space or current user scope.

## Output

List the returned matching nodes with their ids, names, node types, and available location and
content metadata. State when the list is incomplete or when no node matched. Report a typed failure
without fabricating a file. Leave no repository artifacts.
