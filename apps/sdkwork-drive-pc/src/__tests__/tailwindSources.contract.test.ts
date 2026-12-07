import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Tailwind content-source gate.
 *
 * Tailwind 4 auto-detects sources from the CSS file's directory. Every package
 * that renders utility classes therefore has to be listed explicitly, and a
 * missing entry fails silently: the build succeeds, the classes vanish, and the
 * affected screen renders unstyled. This gate is the only thing that turns that
 * silent regression into a failing test.
 */
const TAILWIND_SOURCE_PACKAGES = [
  'sdkwork-drive-pc-drive',
  'sdkwork-drive-pc-file',
  'sdkwork-drive-pc-file-preview',
  'sdkwork-drive-pc-transfer',
  'sdkwork-drive-pc-commons',
  'sdkwork-drive-pc-core',
  'sdkwork-drive-pc-admin-core',
  'sdkwork-drive-pc-admin-operations',
  'sdkwork-drive-pc-admin-storage-buckets',
  'sdkwork-drive-pc-admin-storage-providers',
];

describe('Tailwind content sources', () => {
  const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

  it('lists every package that renders utility classes', () => {
    for (const packageName of TAILWIND_SOURCE_PACKAGES) {
      expect(css).toContain(`@source "../packages/${packageName}/src";`);
    }
  });

  it('scans the preview package before the build strips its classes', () => {
    expect(css).toContain('@source "../packages/sdkwork-drive-pc-file-preview/src";');
  });
});
