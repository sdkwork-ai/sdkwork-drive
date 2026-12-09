# Scan upload acceptance runbook (EN)

Status: active
Owner: SDKWork maintainers
Updated: 2026-12-10

## Purpose

Step-by-step acceptance for the Knowledge Base WeChat cover / inline-image scan
upload before release: desktop QR, phone H5 or WeChat mini program upload,
desktop pickup, upload history and per-user usage, cleanup, and failure paths.

## Prerequisites

1. Drive is deployed and `GET /app/v3/api/drive/scan_upload/config` returns an
   `entryMode` plus a landing URL template (an empty template makes the desktop
   dialog fail closed with an explicit message).
2. For the WeChat mini program: a real appid, `SDKWORK_DRIVE_MP_API_BASE_URL`
   and `SDKWORK_DRIVE_MP_IAM_API_BASE_URL` injected at build time, both origins
   and the object-storage origin in the request-domain allowlist, and either a
   普通链接二维码 rule or a generated URL Link.
3. The H5 entry is reachable and IAM sign-in works.
4. A test account owns a knowledge space; the phone can sign in as the same
   account.

## Steps

### A. Desktop QR

1. Knowledge Base → WeChat publish → article settings → cover → "Scan to upload".
2. Expect: the dialog moves from "generating" to a QR code with a countdown, and
   a `微信扫码上传-cover-<epochMs>` folder appears in the knowledge base tree.
3. "Scan upload is unavailable" means sign-in or deployment configuration is missing.

### B. Phone H5 upload

1. Scan the QR with a phone camera or WeChat; the Drive `/scan-upload` page (or
   the mini program) opens.
2. Sign in if required, pick or take an image, confirm the preview, and upload.
3. Expect: progress reaches 100% and "Upload complete, return to the desktop".

### C. WeChat mini-program upload

1. The mini program signs in silently and shows the same page.
2. Upload an image and expect the success hint.
3. "Service address not configured" means the build-time origins are missing.

### D. Desktop pickup

1. The QR dialog reaches "Phone uploaded, fetching the image" and closes.
2. Cover path: the cropper opens; confirm and keep the cover.
3. Inline-image path: the image is inserted and renders.
4. Expect: the `微信扫码上传-*` folder disappears (share link and folder cleaned).

### E. Upload history and usage

1. Drive settings → Storage → "My uploads": uploaded bytes and file count grow,
   and the new file appears in the recent list.
2. Different test accounts only see their own uploads.

### F. Failures and cleanup

| Scenario | Expected |
| --- | --- |
| Upload after the QR expires | Phone reports expired/invalid; desktop times out |
| Dismiss the dialog | Folder and share link deleted, nothing left behind |
| Image above the deployment limit | Client and server both reject (server 400) |
| Non-image content | Server 400 |
| Upload with a reader share token | Server 403 |
| Close the browser and scan again | Folders older than 24 h are swept automatically |
| Delete the uploaded node | "My uploads" usage drops back |

## Local simulation (no phone required)

Run the desktop-side session simulator with an app account token; it creates the
session folder and share link, prints the landing URL, waits for the upload, and
retrieves the image:

```bash
pnpm scan-upload:qa -- --space <spaceId> [--parent <nodeId>] [--ttl 600] [--keep]
```

`--keep` leaves the folder for investigation.

## Evidence

- Contract and usage: `cargo test -p sdkwork-routes-drive-app-api --test command_routes scan_upload_session_end_to_end_records_user_usage`
- Clients: `pnpm --dir apps/sdkwork-drive-pc typecheck`, `pnpm --dir apps/sdkwork-drive-mini-program typecheck`, `pnpm --dir apps/sdkwork-drive-mini-program build`
- Record each step's result, screenshots and `traceId`; on failure keep the
  folder (`--keep`) and export its `shareLinks` and `nodes` state.
