/* @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DriveBackendSdkClient } from 'sdkwork-drive-pc-admin-core';
import { LanguageProvider } from 'sdkwork-drive-pc-commons';
import { FilesAdminPage } from '../src/pages/FilesAdminPage';

const SPACE_A = {
  id: 'space-a',
  tenantId: 'tenant-001',
  ownerSubjectType: 'team',
  ownerSubjectId: 'team-001',
  displayName: 'Team Space',
  spaceType: 'team',
  lifecycleStatus: 'active',
  version: 1,
};

const SPACE_B = {
  ...SPACE_A,
  id: 'space-b',
  displayName: 'Knowledge Space',
  spaceType: 'knowledge_base',
};

const FOLDER = {
  id: 'folder-docs',
  tenantId: 'tenant-001',
  spaceId: 'space-a',
  spaceName: 'Team Space',
  spaceType: 'team',
  ownerSubjectType: 'team',
  ownerSubjectId: 'team-001',
  parentNodeId: null,
  nodeType: 'folder',
  nodeName: 'Documents',
  filePath: 'Documents',
  fileExtension: null,
  contentType: null,
  contentTypeGroup: null,
  contentLength: '0',
  lifecycleStatus: 'active',
  version: '1',
  createdBy: 'user-001',
  updatedBy: 'user-001',
  createdAt: '2026-11-14T00:00:00Z',
  updatedAt: '2026-11-14T00:00:00Z',
};

const FILE = {
  ...FOLDER,
  id: 'file-report',
  nodeType: 'file',
  nodeName: 'report.pdf',
  filePath: 'Docs/report.pdf',
  fileExtension: 'pdf',
  contentType: 'application/pdf',
  contentTypeGroup: 'document',
  contentLength: '2048',
  version: '12',
};

const CHILD = {
  ...FILE,
  id: 'file-q4',
  parentNodeId: 'folder-docs',
  nodeName: 'Q4.pdf',
  filePath: 'Documents/Q4.pdf',
};

function listPage(items: unknown[], total = items.length) {
  return {
    items,
    pageInfo: {
      mode: 'cursor',
      pageSize: 200,
      totalItems: String(total),
      hasMore: false,
      nextCursor: null,
    },
  };
}

function buildClient() {
  const request = vi.fn(async (input: { operationId: string; query?: Record<string, unknown> }) => {
    if (input.operationId === 'spaces.admin.list') {
      return listPage([SPACE_A, SPACE_B]);
    }
    if (input.operationId === 'files.admin.list') {
      if (input.query?.parent_node_id === 'folder-docs') {
        return listPage([CHILD], 1);
      }
      return listPage([FOLDER, FILE], 2);
    }
    throw new Error(`Unexpected operation ${input.operationId}`);
  });
  return { request, backendSdkClient: { request } as unknown as DriveBackendSdkClient };
}

function renderPage(backendSdkClient: DriveBackendSdkClient, initialSpaceId?: string) {
  render(
    <LanguageProvider defaultLanguage="en-US" resolveHostLanguage={() => 'en-US'}>
      <FilesAdminPage
        backendSdkClient={backendSdkClient}
        getSession={() => ({})}
        initialSpaceId={initialSpaceId}
      />
    </LanguageProvider>,
  );
}

afterEach(() => cleanup());

describe('FilesAdminPage', () => {
  it('browses the selected space root and drills into a folder', async () => {
    const { request, backendSdkClient } = buildClient();

    renderPage(backendSdkClient);

    const folderRow = await screen.findByRole('row', { name: 'Documents (Folder)' });
    expect(screen.getByRole('row', { name: /report\.pdf/ })).toBeTruthy();

    const filesCall = request.mock.calls.find(
      (call) => call[0].operationId === 'files.admin.list',
    );
    expect(filesCall?.[0].query).toMatchObject({
      space_id: 'space-a',
      at_root: true,
      lifecycle_status: 'active',
      page_size: 200,
    });
    expect(filesCall?.[0].query?.parent_node_id).toBeUndefined();

    fireEvent.click(folderRow);

    await screen.findByText('Q4.pdf');
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        operationId: 'files.admin.list',
        query: expect.objectContaining({
          space_id: 'space-a',
          parent_node_id: 'folder-docs',
        }),
      }),
    );
  });

  it('honours the spaces-page handoff and switches spaces from the selector', async () => {
    const { request, backendSdkClient } = buildClient();

    renderPage(backendSdkClient, 'space-b');

    expect((screen.getByLabelText('Space') as HTMLSelectElement).value).toBe('space-b');
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
          operationId: 'files.admin.list',
          query: expect.objectContaining({ space_id: 'space-b', at_root: true }),
        }),
      ),
    );

    fireEvent.change(screen.getByLabelText('Space'), { target: { value: 'space-a' } });

    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
          operationId: 'files.admin.list',
          query: expect.objectContaining({ space_id: 'space-a', at_root: true }),
        }),
      ),
    );
  });

  it('shows an empty state when the tenant has no space', async () => {
    const request = vi.fn(async (input: { operationId: string }) => {
      if (input.operationId === 'spaces.admin.list') {
        return listPage([]);
      }
      throw new Error(`Unexpected operation ${input.operationId}`);
    });
    const backendSdkClient = { request } as unknown as DriveBackendSdkClient;

    renderPage(backendSdkClient);

    expect(await screen.findByText('No Drive spaces yet')).toBeTruthy();
    expect(screen.getByText('This tenant has no Drive space to inspect.')).toBeTruthy();
  });
});
