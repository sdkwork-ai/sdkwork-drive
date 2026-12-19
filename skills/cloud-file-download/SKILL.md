---
name: cloud-file-download
description: "Use when the user asks for a downloadable link for an existing cloud file after locating it in Drive."
owner: "sdkwork-drive"
module: "sdkwork-drive"
standards: AGENT_SKILLS_SPEC.md, SKILL_CAPABILITY_PROTOCOL_SPEC.md, PRIVACY_SPEC.md, SECURITY_SPEC.md
---

# Cloud File Download

Obtain a short-lived download link for one existing file through the `sdkwork-drive` application
API. The skill verifies the node through the owning operation, requests a time-bounded download URL
with the user's session, and returns the link and its expiry.

## When to use

Use this skill when the user:

- already identified a Drive file by id and asks for its download link;
- found a file with `cloud-file-search` and now asks to download it.

Do not use this skill for:

- searching for a file with no id — use `cloud-file-search` first;
- uploading, editing, moving, or deleting a file;
- downloading a folder as an archive — that needs a package capability not bound here;
- fetching a URL from an untrusted source or treating a temporary download URL as long-lived content.

## Inputs

- An existing Drive file node id from the user or a successful search result.
- Optional link lifetime in seconds from 30 to 300 when the user or policy requires a specific
  lifetime; otherwise omit it and let the service choose its policy.
- `references/request-contract.md` for the exact input, operation binding, result, and safety rules.
- `scripts/run.mjs` to retrieve the file metadata and download link.
- A runtime capability bridge exposed as `sdkwork-capability` or named by
  `SDKWORK_CAPABILITY_BIN`.

## Workflow

1. Confirm that the id identifies a file the user is entitled to access. If the user only gave a
   name, search first and do not guess an id.
2. Run `node scripts/run.mjs` with `{"nodeId":"..."}` and optional `ttlSeconds` as JSON on standard
   input. The script calls `nodes.retrieve` to confirm node metadata, then
   `nodes.downloadUrls.retrieve` to obtain the temporary link.
3. On `ok`, give the user the returned download URL with its expiry and reported method. The script
   does not fetch the bytes or save a local file. Do not claim the file was downloaded.
4. On a non-`ok` status, report whether the node was missing, not a file, not accessible, or the
   session required attention. Do not reveal another user's file metadata or retry under a
   different account.

## Rules

- Follow `SKILL_CAPABILITY_PROTOCOL_SPEC.md`: use only `nodes.retrieve` and
  `nodes.downloadUrls.retrieve` through the runtime capability bridge. No login, token, raw HTTP,
  account, or payer handling belongs here.
- Use the verified session and the returned node scope. Never invent, alter, or enumerate node ids
  or assume a node is a file; require the returned `nodeType: "file"` and an active lifecycle.
- A download link is temporary credential-like material. Return it only to the requesting user,
  state its expiry, and never write it to the repository, an artifact, a skill file, or a log. Do
  not append authentication headers or reuse it after expiry.
- Do not download the bytes with a second network client. The link is the complete result of this
  skill; a binary transfer belongs to a separate approved capability.
- File metadata and names may be private. Report only what the task needs and do not copy content
  or unrelated filenames elsewhere, per `PRIVACY_SPEC.md`.

## Verification

Repository maintenance, from the repository root:

```bash
node ../sdkwork-specs/tools/check-agent-skills.mjs --root .
```

A completed invocation satisfies all of these:

- the response has a matching `protocolVersion` and `requestId`;
- `status` is `ok`, the returned file has `nodeType: "file"` and an active lifecycle, and the URL
  and expiry came from the download-link operation;
- the report gives the link only to the requester and never claims that the file was saved;
- no repository file or skill artifact contains the temporary URL.

## Output

Report the returned file name and id, the temporary download URL, its expiry, and the reported
method. Say clearly that the link is short-lived. Report typed failures without exposing a
different user's data or inventing a URL. Leave no repository artifacts.
