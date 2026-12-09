/**
 * Pure-logic tests for the scan-upload mini program.
 *
 * Runs under `node --import tsx` so the page's runtime modules can be imported
 * without a WeChat host. Run with `pnpm test` from the app root.
 */
import assert from 'node:assert/strict';

import { parseScanUploadTarget } from '../src/runtime/target.ts';

const cases = [
  {
    name: 'reads the target from a 普通链接二维码 q URL',
    options: {
      q: 'https%3A%2F%2Fdrive.example.com%2Fscan-upload%3Fs%3Dspace-1%26f%3Dfolder-1%26t%3Dtoken-1%26p%3Dcover',
    },
    expected: { spaceId: 'space-1', folderId: 'folder-1', token: 'token-1', purpose: 'cover' },
  },
  {
    name: 'reads a token that lives in the URL fragment',
    options: { q: 'https://drive.example.com/scan-upload?s=space-2&f=folder-2#t=token-2&p=editor-image' },
    expected: { spaceId: 'space-2', folderId: 'folder-2', token: 'token-2', purpose: 'editor-image' },
  },
  {
    name: 'reads direct URL Link parameters and defaults the purpose',
    options: { s: 'space-3', f: 'folder-3', t: 'token-3' },
    expected: { spaceId: 'space-3', folderId: 'folder-3', token: 'token-3', purpose: 'cover' },
  },
  {
    name: 'direct parameters override the q URL',
    options: { q: 'https://x/scan-upload?s=old&f=folder&t=old-token', s: 'new', t: 'new-token' },
    expected: { spaceId: 'new', folderId: 'folder', token: 'new-token', purpose: 'cover' },
  },
  { name: 'rejects a missing token', options: { s: 's', f: 'f' }, expected: null },
  { name: 'rejects an empty q URL', options: { q: 'https://x/scan-upload' }, expected: null },
  {
    name: 'keeps direct launch parameters verbatim (the platform decodes them)',
    options: { s: 'space 1', f: 'folder/1', t: 'token+1' },
    expected: { spaceId: 'space 1', folderId: 'folder/1', token: 'token+1', purpose: 'cover' },
  },
];

for (const testCase of cases) {
  const actual = parseScanUploadTarget(testCase.options);
  assert.deepEqual(actual, testCase.expected, testCase.name);
}

console.log(`scan-upload target tests passed (${cases.length})`);
