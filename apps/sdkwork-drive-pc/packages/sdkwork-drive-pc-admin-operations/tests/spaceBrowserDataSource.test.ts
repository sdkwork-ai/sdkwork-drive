import { describe, expect, it, vi } from 'vitest';
import type { DriveBackendSdkClient } from 'sdkwork-drive-pc-admin-core';
import { createSpaceBrowserDataSource } from '../src/space-browser/spaceBrowserDataSource';

const FILE_RECORD = {
  id: 'node-001',
  tenantId: 'tenant-001',
  spaceId: 'space-001',
  spaceName: 'Team Space',
  spaceType: 'team',
  ownerSubjectType: 'team',
  ownerSubjectId: 'team-001',
  parentNodeId: 'folder-001',
  nodeType: 'file',
  nodeName: 'report.pdf',
  filePath: 'Docs/report.pdf',
  fileExtension: 'pdf',
  contentType: 'application/pdf',
  contentTypeGroup: 'document',
  contentLength: '9223372036854775807',
  lifecycleStatus: 'active',
  version: '9223372036854775807',
  createdBy: 'user-001',
  updatedBy: 'user-001',
  createdAt: '2026-11-14T00:00:00Z',
  updatedAt: '2026-11-14T01:00:00Z',
};

function buildDataSource() {
  const request = vi.fn(
    async (_input: { operationId: string; query?: Record<string, unknown> }) => ({
      items: [FILE_RECORD],
      pageInfo: {
        mode: 'cursor',
        pageSize: 200,
        totalItems: '3',
        hasMore: true,
        nextCursor: 'opaque-next',
      },
    }),
  );
  const backendSdkClient = { request } as unknown as DriveBackendSdkClient;
  return {
    request,
    dataSource: createSpaceBrowserDataSource({ backendSdkClient }),
  };
}

describe('createSpaceBrowserDataSource', () => {
  it('asks for the space root through at_root and never sends a parent id', async () => {
    const { request, dataSource } = buildDataSource();

    const page = await dataSource.listNodes({
      spaceId: 'space-001',
      atRoot: true,
      pageSize: 200,
    });

    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[0]).toMatchObject({
      operationId: 'files.admin.list',
      query: {
        space_id: 'space-001',
        at_root: true,
        lifecycle_status: 'active',
        page_size: 200,
      },
    });
    expect(request.mock.calls[0]?.[0].query).not.toHaveProperty('parent_node_id');
    expect(page.nextPageToken).toBe('opaque-next');
    expect(page.total).toBe(3);
  });

  it('drills into a folder with parent_node_id and preserves int64 wire strings', async () => {
    const { request, dataSource } = buildDataSource();

    const page = await dataSource.listNodes({
      spaceId: 'space-001',
      parentNodeId: 'folder-001',
      nodeType: 'file',
      contentTypeGroup: 'document',
    });

    expect(request.mock.calls[0]?.[0]).toMatchObject({
      query: {
        space_id: 'space-001',
        parent_node_id: 'folder-001',
        node_type: 'file',
        content_type_group: 'document',
      },
    });
    expect(request.mock.calls[0]?.[0].query).not.toHaveProperty('at_root');
    expect(page.items[0]?.contentLength).toBe('9223372036854775807');
    expect(page.items[0]?.version).toBe('9223372036854775807');
    expect(page.items[0]?.nodeType).toBe('file');
  });

  it('searches the whole space by omitting both hierarchy filters', async () => {
    const { request, dataSource } = buildDataSource();

    await dataSource.listNodes({
      spaceId: 'space-001',
      keyword: 'q4',
      pageToken: 'opaque-next',
    });

    const input = request.mock.calls[0]?.[0];
    expect(input?.query).toMatchObject({
      space_id: 'space-001',
      keyword: 'q4',
      cursor: 'opaque-next',
    });
    expect(input?.query).not.toHaveProperty('at_root');
    expect(input?.query).not.toHaveProperty('parent_node_id');
  });
});
