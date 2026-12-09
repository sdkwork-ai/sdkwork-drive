#!/usr/bin/env node
/**
 * Desktop-side simulator for the scan-upload acceptance runbook.
 *
 * Plays the part the Knowledge Base desktop editor plays: creates a temporary
 * folder plus a short-lived writer share link, prints the landing URL the QR
 * code would encode, waits for the phone to upload, retrieves the image, and
 * then cleans the session up.
 *
 * Authentication is a real dual-token Drive app session (the same credentials
 * the desktop app sends), supplied through the environment:
 *
 *   SCAN_QA_BASE_URL=https://drive.example.com
 *   SCAN_QA_AUTH_TOKEN=<Bearer token>
 *   SCAN_QA_ACCESS_TOKEN=<Access-Token>
 *
 * Usage:
 *   node --import tsx scripts/scan-upload-qa.mjs --space <spaceId> [--parent <nodeId>] [--ttl 600] [--keep]
 *
 * For local QA only: tokens are read from the environment and never logged.
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SDK_ENTRY = fileURLToPath(
  new URL('../sdks/sdkwork-drive-app-sdk/sdkwork-drive-app-sdk-typescript/src/index.ts', import.meta.url),
);
const COMMON_ENTRY = fileURLToPath(
  new URL('../../sdkwork-sdk-commons/sdkwork-sdk-common-typescript/src/index.ts', import.meta.url),
);
const { createClient } = await import(pathToFileURL(SDK_ENTRY).href);
const { DefaultAuthTokenManager } = await import(pathToFileURL(COMMON_ENTRY).href);

const SCAN_RESOURCE_TYPE = 'drive.scan_upload';
const SCAN_SCENE = 'drive-scan-upload';
const SCAN_SOURCE = 'scan-upload-acceptance';

function parseArgs(argv) {
  const args = { space: '', parent: '', ttl: 600, keep: false, help: false };
  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--') continue;
    if (arg === '--space') args.space = argv[++index] ?? '';
    else if (arg === '--parent') args.parent = argv[++index] ?? '';
    else if (arg === '--ttl') args.ttl = Number(argv[++index] ?? '600');
    else if (arg === '--keep') args.keep = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  return args;
}

function usage() {
  console.log(
    'Usage: node --import tsx scripts/scan-upload-qa.mjs --space <spaceId> [--parent <nodeId>] [--ttl 600] [--keep]',
  );
  console.log('Environment: SCAN_QA_BASE_URL, SCAN_QA_AUTH_TOKEN, SCAN_QA_ACCESS_TOKEN');
}

function renderLandingUrl(template, values) {
  return template
    .replaceAll('{spaceId}', values.spaceId)
    .replaceAll('{nodeId}', values.nodeId)
    .replaceAll('{token}', values.token)
    .replaceAll('{purpose}', values.purpose);
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help) {
    usage();
    return;
  }
  const baseUrl = (process.env.SCAN_QA_BASE_URL ?? '').trim();
  const authToken = (process.env.SCAN_QA_AUTH_TOKEN ?? '').trim();
  const accessToken = (process.env.SCAN_QA_ACCESS_TOKEN ?? '').trim();
  if (baseUrl === '' || authToken === '' || accessToken === '' || args.space.trim() === '') {
    usage();
    process.exitCode = 1;
    return;
  }

  const tokenManager = new DefaultAuthTokenManager();
  tokenManager.setTokens({ accessToken, authToken });
  const client = createClient({ baseUrl, authMode: 'dual-token', tokenManager });

  const config = await client.drive.scanUpload.config.retrieve();
  if (!config.landingUrlTemplate) {
    console.error('deployment publishes no landing URL template; set SDKWORK_DRIVE_SCAN_UPLOAD_LANDING_URL_TEMPLATE');
    process.exitCode = 1;
    return;
  }

  const now = Date.now();
  const folderName = `微信扫码上传-qa-${now}`;
  const folder = await client.drive.nodes.folders.create({
    spaceId: args.space,
    ...(args.parent.trim() === '' ? {} : { parentNodeId: args.parent }),
    nodeName: folderName,
  });
  const link = await client.drive.shareLinks.create(folder.id, {
    id: randomUUID(),
    role: 'writer',
    expiresAtEpochMs: String(now + args.ttl * 1000),
  });
  const landingUrl = renderLandingUrl(config.landingUrlTemplate, {
    spaceId: args.space,
    nodeId: folder.id,
    token: link.token,
    purpose: 'qa',
  });
  console.log(`folder:      ${folder.id}`);
  console.log(`share link:  ${link.id}`);
  console.log(`expires in:  ${args.ttl}s`);
  console.log(`scan URL:    ${landingUrl}`);
  console.log('waiting for a phone upload...');

  const deadline = Date.now() + args.ttl * 1000;
  let uploaded = null;
  while (Date.now() < deadline) {
    const page = await client.drive.nodes.list(args.space, { parentNodeId: folder.id, pageSize: '50' });
    const file = (page.items ?? []).find((node) => node.nodeType === 'file');
    if (file) {
      uploaded = file;
      break;
    }
    await delay(2000);
  }

  if (!uploaded) {
    console.error('no upload arrived before the session expired');
    process.exitCode = 1;
  } else {
    console.log(`uploaded:    ${uploaded.nodeName} (${uploaded.contentLength ?? '?'} bytes)`);
    const content = await client.drive.nodes.content.retrieve(uploaded.id, { encoding: 'base64' });
    const bytes = Buffer.from(content.data ?? '', 'base64');
    const outDir = path.join(process.cwd(), '.scan-upload-qa');
    mkdirSync(outDir, { recursive: true });
    const outFile = path.join(outDir, `${uploaded.id}.jpg`);
    writeFileSync(outFile, bytes);
    console.log(`saved:       ${outFile} (${bytes.byteLength} bytes)`);
    const usage = await client.drive.uploads.usage.retrieve();
    console.log(`my uploads:  ${usage.usedBytes} bytes across ${usage.uploadCount} file(s)`);
  }

  if (!args.keep) {
    await client.drive.shareLinks.delete(link.id).catch(() => {});
    await client.drive.nodes.delete(folder.id).catch(() => {});
    console.log('session folder and share link removed');
  } else {
    console.log('--keep set: session folder and share link left in place');
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
