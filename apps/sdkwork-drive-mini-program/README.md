# SDKWork Drive WeChat mini program

One-page WeChat mini program that completes the Drive **scan-to-upload** flow
from a phone:

1. the desktop editor creates a temporary Drive folder plus a short-lived
   `writer` share link and renders the landing URL as a QR code;
2. WeChat opens this mini program (via a 普通链接二维码 rule or a URL Link);
3. the page reads `s` (space), `f` (folder), `t` (share token) and `p` (purpose)
   from the launch URL, signs in silently with `wx.login` →
   `oauth.miniProgramSessions.create`, and uploads the picked image into the
   session folder with the share token;
4. the desktop polls the folder and retires the session.

## Prerequisites

- A WeChat mini-program appid; replace `touristappid` in `project.config.json`.
- Two origins must be whitelisted as **request domains** in the mini program
  admin console and injected at build time:

  ```bash
  SDKWORK_DRIVE_MP_API_BASE_URL=https://drive.example.com \
  SDKWORK_DRIVE_MP_IAM_API_BASE_URL=https://api.example.com \
  pnpm build
  ```

  `SDKWORK_DRIVE_MP_IAM_API_BASE_URL` serves `oauth.miniProgramSessions.create`;
  when omitted it falls back to the Drive origin (a standalone gateway serves
  both). An unset Drive origin makes the page fail closed with a readable
  message.
- The object-storage origin that serves the presigned part uploads must also be
  whitelisted as a request domain. Browser CORS does not apply inside WeChat, but
  the request-domain check does.
- For WeChat scan → mini program, register the landing URL prefix under
  「扫普通链接二维码打开小程序」 in the mini program admin console. The same URL
  keeps working as the H5 page in other scanners.

## Commands

```bash
pnpm install            # from the repository root
pnpm build              # bundle src/ into dist/
pnpm typecheck          # tsc --noEmit
pnpm test               # pure-logic tests (scan target parsing)
```

Open this directory in WeChat devtools; `project.config.json` points
`miniprogramRoot` at `dist/`.
