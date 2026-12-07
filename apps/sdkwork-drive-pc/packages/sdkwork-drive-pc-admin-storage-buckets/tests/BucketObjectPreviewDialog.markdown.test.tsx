/* @vitest-environment jsdom */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type {
  StorageProviderAdminService,
  StorageProviderObjectView,
  StorageProviderView,
} from 'sdkwork-drive-pc-admin-storage-providers';
import { BucketObjectPreviewDialog } from '../src/components/BucketObjectPreviewDialog';

const PROVIDER = {
  id: 'provider-1',
  displayName: 'MinIO',
  endpointUrl: 'https://minio.internal',
  region: 'cn-north-1',
} as unknown as StorageProviderView;

const MARKDOWN_OBJECT: StorageProviderObjectView = {
  key: 'docs/readme.md',
  sizeBytes: 48,
  contentType: 'text/markdown',
  isFolder: false,
  lastModifiedIso: '2026-09-30T10:00:00Z',
};

const MARKDOWN = '# Bucket notes\n\n| Item | Amount |\n| --- | --- |\n| Hosting | 1200 |';

function createService(): StorageProviderAdminService {
  return {
    readObjectContent: async () => ({
      content: Buffer.from(MARKDOWN, 'utf8').toString('base64'),
      contentType: 'text/markdown',
    }),
  } as unknown as StorageProviderAdminService;
}

afterEach(cleanup);

describe('BucketObjectPreviewDialog rendering', () => {
  it('renders Markdown objects through the shared preview surface', async () => {
    render(
      <BucketObjectPreviewDialog
        bucket="team-assets"
        object={MARKDOWN_OBJECT}
        onClose={() => undefined}
        provider={PROVIDER}
        service={createService()}
      />,
    );

    // 桶对象走的是同一套预览组件：Markdown 被渲染成标题与表格，而不是一段原文。
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bucket notes' }),
    ).toBeDefined();
    expect(screen.getByRole('table')).toBeDefined();
    expect(screen.getByRole('columnheader', { name: 'Amount' })).toBeDefined();
  });
});
