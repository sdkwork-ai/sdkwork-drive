#!/usr/bin/env node
/**
 * Builds the runnable WeChat mini-program package.
 *
 * WeChat loads CommonJS and cannot resolve the workspace `@sdkwork/*` sources,
 * so each entry is bundled with esbuild into `dist/`, and the static
 * `app.json` / WXML / WXSS files are copied beside it. `project.config.json`
 * points the devtools at `dist/`.
 *
 * The Drive API origin is deployment-specific and injected at build time:
 *
 *   SDKWORK_DRIVE_MP_API_BASE_URL=https://drive.example.com pnpm build
 */
import { createRequire } from 'node:module';
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const esbuild = require('esbuild');

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcRoot = path.join(appRoot, 'src');
const outRoot = path.join(appRoot, 'dist');
const apiBaseUrl = (process.env.SDKWORK_DRIVE_MP_API_BASE_URL ?? '').trim();
const iamApiBaseUrl = (process.env.SDKWORK_DRIVE_MP_IAM_API_BASE_URL ?? '').trim();

const entries = [
  { entry: 'src/app.ts', outfile: 'dist/app.js' },
  { entry: 'src/pages/scan-upload/index.ts', outfile: 'dist/pages/scan-upload/index.js' },
];
const staticFiles = [
  'src/app.json',
  'src/app.wxss',
  'src/sitemap.json',
  'src/pages/scan-upload/index.json',
  'src/pages/scan-upload/index.wxml',
  'src/pages/scan-upload/index.wxss',
];

rmSync(outRoot, { recursive: true, force: true });
mkdirSync(path.join(outRoot, 'pages/scan-upload'), { recursive: true });
for (const file of staticFiles) {
  const target = path.join(appRoot, file.replace(/^src\//, 'dist/'));
  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(path.join(appRoot, file), target);
}

const appJson = JSON.parse(readFileSync(path.join(srcRoot, 'app.json'), 'utf8'));
for (const page of appJson.pages ?? []) {
  const source = path.join(srcRoot, `${page}.ts`);
  if (!require('node:fs').existsSync(source)) {
    console.error(`[drive-mp] app.json declares a page without an entry: ${page}`);
    process.exit(1);
  }
}

for (const { entry, outfile } of entries) {
  await esbuild.build({
    entryPoints: [path.join(appRoot, entry)],
    outfile: path.join(appRoot, outfile),
    bundle: true,
    format: 'cjs',
    platform: 'neutral',
    target: ['es2020'],
    minify: true,
    sourcemap: false,
    logLevel: 'info',
    absWorkingDir: appRoot,
    define: {
      __DRIVE_MP_API_BASE_URL__: JSON.stringify(apiBaseUrl),
      __DRIVE_MP_IAM_API_BASE_URL__: JSON.stringify(iamApiBaseUrl),
      'process.env.NODE_ENV': '"production"',
    },
  });
}

console.log(
  `[drive-mp] built ${path.relative(appRoot, outRoot)} (apiBaseUrl=${apiBaseUrl === '' ? 'UNSET' : apiBaseUrl})`,
);
