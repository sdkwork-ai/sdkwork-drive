/* @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from 'sdkwork-drive-pc-commons';
import { SpaceFileBrowser } from '../src/space-browser/SpaceFileBrowser';
import type {
  SpaceBrowserDataSource,
  SpaceBrowserActions,
  SpaceBrowserNode,
  SpaceBrowserUploader,
} from '../src/space-browser/types';

const SPACE = {
  id: 'space-001',
  displayName: 'Team Space',
  spaceType: 'team',
  ownerSubjectType: 'team',
  ownerSubjectId: 'team-001',
};

const ROOT_FOLDER: SpaceBrowserNode = {
  id: 'folder-docs',
  spaceId: 'space-001',
  spaceName: 'Team Space',
  spaceType: 'team',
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
  ownerSubjectType: 'team',
  ownerSubjectId: 'team-001',
  createdBy: 'user-001',
  updatedBy: 'user-001',
  createdAt: '2026-11-14T00:00:00Z',
  updatedAt: '2026-11-14T00:00:00Z',
};

const ROOT_FILE: SpaceBrowserNode = {
  ...ROOT_FOLDER,
  id: 'file-report',
  parentNodeId: null,
  nodeType: 'file',
  nodeName: 'report.pdf',
  filePath: 'Docs/report.pdf',
  fileExtension: 'pdf',
  contentType: 'application/pdf',
  contentTypeGroup: 'document',
  contentLength: '2048',
  version: '12',
};

const CHILD_FILE: SpaceBrowserNode = {
  ...ROOT_FILE,
  id: 'file-q4',
  parentNodeId: 'folder-docs',
  nodeName: 'Q4.pdf',
  filePath: 'Documents/Q4.pdf',
};

const TRASHED_FILE: SpaceBrowserNode = {
  ...ROOT_FILE,
  id: 'file-trashed',
  nodeName: 'old.pdf',
  filePath: 'old.pdf',
  lifecycleStatus: 'trashed',
};

afterEach(() => cleanup());

function renderBrowser(
  dataSource: SpaceBrowserDataSource,
  uploader?: SpaceBrowserUploader,
  actions?: SpaceBrowserActions,
  currentUserId?: string,
) {
  render(
    <LanguageProvider defaultLanguage="en-US" resolveHostLanguage={() => 'en-US'}>
      <SpaceFileBrowser
        actions={actions}
        currentUserId={currentUserId}
        dataSource={dataSource}
        space={SPACE}
        uploader={uploader}
      />
    </LanguageProvider>,
  );
}

describe('SpaceFileBrowser', () => {
  it('opens a folder with parent_node_id and returns to the space root through the breadcrumb', async () => {
    const listNodes = vi.fn(async (query: { parentNodeId?: string; atRoot?: boolean }) => {
      if (query.parentNodeId === 'folder-docs') {
        return { items: [CHILD_FILE], total: 1 };
      }
      return { items: [ROOT_FOLDER, ROOT_FILE], total: 2 };
    });

    renderBrowser({ listNodes });

    const folderRow = await screen.findByRole('row', { name: 'Documents (Folder)' });
    expect(screen.getByRole('row', { name: /report\.pdf/ })).toBeTruthy();
    expect(listNodes.mock.calls[0]?.[0]).toMatchObject({
      spaceId: 'space-001',
      atRoot: true,
      pageSize: 200,
    });
    expect(listNodes.mock.calls[0]?.[0].parentNodeId).toBeUndefined();

    fireEvent.click(folderRow);

    await screen.findByText('Q4.pdf');
    expect(listNodes).toHaveBeenLastCalledWith(
      expect.objectContaining({
        spaceId: 'space-001',
        parentNodeId: 'folder-docs',
      }),
    );
    // The current folder is a disabled breadcrumb node, not a folder row.
    const currentCrumb = screen
      .getAllByRole('button', { name: 'Documents' })
      .find((candidate) => candidate.getAttribute('aria-current') === 'location');
    expect(currentCrumb).toBeTruthy();
    expect((currentCrumb as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Team Space' }));

    await screen.findByRole('row', { name: 'Documents (Folder)' });
    expect(screen.queryByRole('row', { name: /Q4\.pdf/ })).toBeNull();
    expect(listNodes).toHaveBeenLastCalledWith(
      expect.objectContaining({ spaceId: 'space-001', atRoot: true }),
    );
  });

  it('searches the whole space after the debounce window', async () => {
    const listNodes = vi.fn(async (query: { keyword?: string }) => {
      if (query.keyword) {
        return { items: [ROOT_FILE], total: 1 };
      }
      return { items: [ROOT_FOLDER, ROOT_FILE], total: 2 };
    });

    renderBrowser({ listNodes });
    await screen.findByRole('row', { name: 'Documents (Folder)' });

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'report' } });

    await waitFor(
      () =>
        expect(listNodes).toHaveBeenLastCalledWith(
          expect.objectContaining({
            spaceId: 'space-001',
            keyword: 'report',
            atRoot: undefined,
            parentNodeId: undefined,
          }),
        ),
      { timeout: 2000 },
    );
    expect(await screen.findByText(/Search results for "report"/)).toBeTruthy();
    await screen.findByRole('row', { name: /report\.pdf/ });
    expect(screen.queryByRole('row', { name: 'Documents (Folder)' })).toBeNull();
  });

  it('filters by content type from the sidebar without another server round trip', async () => {
    const listNodes = vi.fn(async () => ({ items: [ROOT_FOLDER, ROOT_FILE], total: 2 }));

    renderBrowser({ listNodes });
    await screen.findByRole('row', { name: /report\.pdf/ });
    const callsBeforeFilter = listNodes.mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: 'Folders' }));

    await waitFor(() =>
      expect(screen.queryByRole('row', { name: /report\.pdf/ })).toBeNull(),
    );
    expect(screen.getByRole('row', { name: 'Documents (Folder)' })).toBeTruthy();
    expect(listNodes.mock.calls.length).toBe(callsBeforeFilter);

    fireEvent.click(screen.getByRole('button', { name: 'Images' }));

    expect(await screen.findByText('No items match these filters')).toBeTruthy();
  });

  it('shows node metadata without numeric coercion and closes on Escape', async () => {
    const listNodes = vi.fn(async () => ({ items: [ROOT_FILE], total: 1 }));

    renderBrowser({ listNodes });
    await screen.findByRole('row', { name: /report\.pdf/ });

    fireEvent.click(screen.getByRole('row', { name: /report\.pdf/ }));

    expect(await screen.findByText('File details')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('file-report')).toBeTruthy();
    expect(screen.getByText('application/pdf')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText('File details')).toBeNull());
  });

  it('loads the next page with the continuation cursor', async () => {
    const listNodes = vi.fn(
      async (query: { pageToken?: string }) => {
        if (query.pageToken) {
          return { items: [ROOT_FOLDER], total: 2 };
        }
        return { items: [ROOT_FILE], total: 2, nextPageToken: 'next-page' };
      },
    );

    renderBrowser({ listNodes });
    await screen.findByRole('row', { name: /report\.pdf/ });

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));

    await screen.findByRole('row', { name: 'Documents (Folder)' });
    expect(listNodes).toHaveBeenLastCalledWith(
      expect.objectContaining({ pageToken: 'next-page' }),
    );
    expect(screen.getByText('All 2 items loaded')).toBeTruthy();
  });

  it('shows an empty state for a folder without children', async () => {
    const listNodes = vi.fn(async () => ({ items: [], total: 0 }));

    renderBrowser({ listNodes });

    expect(await screen.findByText('This folder is empty')).toBeTruthy();
    expect(screen.getByText('There are no files or folders at this location.')).toBeTruthy();
  });

  it('uploads a selected file into the space root and refreshes the list', async () => {
    const listNodes = vi.fn(async () => ({ items: [ROOT_FILE], total: 1 }));
    const uploadFile = vi.fn(
      async (request: { onProgress?: (progress: unknown) => void }) => {
        request.onProgress?.({ uploadedBytes: 512, totalBytes: 1024, percent: 50 });
        request.onProgress?.({ uploadedBytes: 1024, totalBytes: 1024, percent: 100 });
        return { nodeId: 'file-new' };
      },
    );
    const uploader: SpaceBrowserUploader = {
      uploadFile: uploadFile as SpaceBrowserUploader['uploadFile'],
      maxFileSizeBytes: 1024 * 1024,
    };

    renderBrowser({ listNodes }, uploader);
    await screen.findByRole('row', { name: /report\.pdf/ });
    const callsBeforeUpload = listNodes.mock.calls.length;

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeTruthy();
    const pickerClick = vi
      .spyOn(HTMLInputElement.prototype, 'click')
      .mockImplementation(() => {});
    fireEvent.click(screen.getByRole('button', { name: 'Upload files' }));
    expect(pickerClick).toHaveBeenCalledTimes(1);
    pickerClick.mockRestore();

    const file = new File(['hello'], 'hello.txt', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(uploadFile).toHaveBeenCalledTimes(1));
    expect(uploadFile.mock.calls[0]?.[0]).toMatchObject({
      spaceId: 'space-001',
      parentNodeId: undefined,
    });
    expect(await screen.findByText('Completed')).toBeTruthy();
    expect(await screen.findByText('Uploaded 1 file(s)')).toBeTruthy();
    await waitFor(() =>
      expect(listNodes.mock.calls.length).toBeGreaterThan(callsBeforeUpload),
    );
  });

  it('uploads into the open folder and rejects an oversized file before the transport call', async () => {
    const listNodes = vi.fn(
      async (query: { parentNodeId?: string }) =>
        query.parentNodeId === 'folder-docs'
          ? { items: [CHILD_FILE], total: 1 }
          : { items: [ROOT_FOLDER, ROOT_FILE], total: 2 },
    );
    const uploadFile = vi.fn(
      async (_request: { spaceId?: string; parentNodeId?: string }) => ({ nodeId: 'file-new' }),
    );
    const uploader: SpaceBrowserUploader = {
      uploadFile: uploadFile as SpaceBrowserUploader['uploadFile'],
      maxFileSizeBytes: 4,
    };

    renderBrowser({ listNodes }, uploader);
    fireEvent.click(await screen.findByRole('row', { name: 'Documents (Folder)' }));
    await screen.findByRole('row', { name: /Q4\.pdf/ });

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, {
      target: {
        files: [
          new File(['ok'], 'small.txt', { type: 'text/plain' }),
          new File(['too large'], 'large.txt', { type: 'text/plain' }),
        ],
      },
    });

    await waitFor(() => expect(uploadFile).toHaveBeenCalledTimes(1));
    expect(uploadFile.mock.calls[0]?.[0]).toMatchObject({
      spaceId: 'space-001',
      parentNodeId: 'folder-docs',
    });
    expect(await screen.findByText('File exceeds the 4 B limit')).toBeTruthy();
    expect(screen.getByText('Failed')).toBeTruthy();
  });

  it('creates a folder in the current location', async () => {
    const listNodes = vi.fn(async () => ({ items: [ROOT_FOLDER, ROOT_FILE], total: 2 }));
    const createFolder = vi.fn(async () => ({ id: 'folder-new' }));

    renderBrowser({ listNodes }, undefined, { createFolder });
    await screen.findByRole('row', { name: /report\.pdf/ });

    fireEvent.click(screen.getByRole('button', { name: 'New folder' }));
    const input = await screen.findByRole('textbox');
    fireEvent.change(input, { target: { value: 'Contracts' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() =>
      expect(createFolder).toHaveBeenCalledWith({
        spaceId: 'space-001',
        parentNodeId: undefined,
        name: 'Contracts',
      }),
    );
    expect(await screen.findByText('Done')).toBeTruthy();
  });

  it('renames a node from the row action menu', async () => {
    const listNodes = vi.fn(async () => ({ items: [ROOT_FILE], total: 1 }));
    const renameNode = vi.fn(async () => undefined);

    renderBrowser({ listNodes }, undefined, { renameNode });
    const row = await screen.findByRole('row', { name: /report\.pdf/ });

    fireEvent.click(within(row).getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));

    const input = await screen.findByRole('textbox');
    fireEvent.change(input, { target: { value: 'renamed.pdf' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(renameNode).toHaveBeenCalledWith({
        spaceId: 'space-001',
        nodeId: 'file-report',
        name: 'renamed.pdf',
      }),
    );
  });

  it('moves a node to another folder through the picker', async () => {
    const listNodes = vi.fn(async (query: { nodeType?: string }) => {
      if (query.nodeType === 'folder') {
        return { items: [ROOT_FOLDER], total: 1 };
      }
      return { items: [ROOT_FILE], total: 1 };
    });
    const moveNode = vi.fn(async () => undefined);

    renderBrowser({ listNodes }, undefined, { moveNode });
    const row = await screen.findByRole('row', { name: /report\.pdf/ });

    fireEvent.click(within(row).getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Move to/ }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(await within(dialog).findByRole('radio', { name: 'Documents' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move' }));

    await waitFor(() =>
      expect(moveNode).toHaveBeenCalledWith({
        spaceId: 'space-001',
        nodeId: 'file-report',
        targetParentNodeId: 'folder-docs',
      }),
    );
  });

  it('moves a node to the trash after confirmation', async () => {
    const listNodes = vi.fn(async () => ({ items: [ROOT_FILE], total: 1 }));
    const trashNode = vi.fn(async () => undefined);

    renderBrowser({ listNodes }, undefined, { trashNode });
    const row = await screen.findByRole('row', { name: /report\.pdf/ });

    fireEvent.click(within(row).getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Move to trash' }));

    await waitFor(() =>
      expect(trashNode).toHaveBeenCalledWith({
        spaceId: 'space-001',
        node: expect.objectContaining({ id: 'file-report' }),
      }),
    );
  });

  it('lists the trash and restores an item from it', async () => {
    const listNodes = vi.fn(async (query: { lifecycleStatus?: string }) => {
      if (query.lifecycleStatus === 'trashed') {
        return { items: [TRASHED_FILE], total: 1 };
      }
      return { items: [ROOT_FILE], total: 1 };
    });
    const restoreNode = vi.fn(async () => undefined);

    renderBrowser({ listNodes }, undefined, { restoreNode });
    await screen.findByRole('row', { name: /report\.pdf/ });

    fireEvent.click(screen.getByRole('button', { name: 'Trash' }));
    const trashedRow = await screen.findByRole('row', { name: /old\.pdf/ });
    expect(listNodes).toHaveBeenLastCalledWith(
      expect.objectContaining({ lifecycleStatus: 'trashed' }),
    );

    fireEvent.click(within(trashedRow).getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Restore' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore' }));

    await waitFor(() =>
      expect(restoreNode).toHaveBeenCalledWith({
        spaceId: 'space-001',
        node: expect.objectContaining({ id: 'file-trashed' }),
      }),
    );
  });

  it('batch-deletes the selected rows', async () => {
    const listNodes = vi.fn(async () => ({ items: [ROOT_FOLDER, ROOT_FILE], total: 2 }));
    const trashNode = vi.fn(async () => undefined);

    renderBrowser({ listNodes }, undefined, { trashNode });
    await screen.findByRole('row', { name: /report\.pdf/ });

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete selected' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete selected' }));

    await waitFor(() => expect(trashNode).toHaveBeenCalledTimes(2));
    expect(trashNode).toHaveBeenCalledWith(
      expect.objectContaining({ node: expect.objectContaining({ id: 'file-report' }) }),
    );
  });

  it('filters by the drive type buckets and clears the chip', async () => {
    const listNodes = vi.fn(async () => ({ items: [ROOT_FOLDER, ROOT_FILE], total: 2 }));

    renderBrowser({ listNodes });
    await screen.findByRole('row', { name: /report\.pdf/ });

    fireEvent.click(screen.getByRole('button', { name: 'Type' }));
    fireEvent.click(await screen.findByRole('menuitemradio', { name: 'PDF' }));

    await waitFor(() =>
      expect(screen.queryByRole('row', { name: 'Documents (Folder)' })).toBeNull(),
    );
    expect(screen.getByRole('row', { name: /report\.pdf/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Clear type filter' }));

    await screen.findByRole('row', { name: 'Documents (Folder)' });
    expect(screen.getByRole('row', { name: /report\.pdf/ })).toBeTruthy();
  });

  it('filters by modified range using the shared date presets', async () => {
    const recent = {
      ...ROOT_FILE,
      id: 'file-recent',
      nodeName: 'recent.pdf',
      updatedAt: new Date().toISOString(),
    };
    const listNodes = vi.fn(async () => ({ items: [recent, ROOT_FILE], total: 2 }));

    renderBrowser({ listNodes });
    await screen.findByRole('row', { name: /recent\.pdf/ });

    fireEvent.click(screen.getByRole('button', { name: 'Modified' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Last 7 days' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() =>
      expect(screen.queryByRole('row', { name: /report\.pdf/ })).toBeNull(),
    );
    expect(screen.getByText('recent.pdf')).toBeTruthy();
  });

  it('filters by source/creator when the operator id is available', async () => {
    const mine = { ...ROOT_FILE, id: 'file-mine', nodeName: 'mine.pdf' };
    const other = {
      ...ROOT_FILE,
      id: 'file-other',
      nodeName: 'other.pdf',
      createdBy: 'user-002',
    };
    const listNodes = vi.fn(async () => ({ items: [mine, other], total: 2 }));

    renderBrowser({ listNodes }, undefined, undefined, 'user-001');
    await screen.findByRole('row', { name: /mine\.pdf/ });

    fireEvent.click(screen.getByRole('button', { name: 'Source' }));
    fireEvent.click(await screen.findByRole('radio', { name: 'Uploaded by me' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    await waitFor(() =>
      expect(screen.queryByRole('row', { name: /other\.pdf/ })).toBeNull(),
    );
    expect(screen.getByRole('row', { name: /mine\.pdf/ })).toBeTruthy();
  });
});
