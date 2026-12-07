/* @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from 'sdkwork-drive-pc-commons';
import type { FilePreviewResource } from 'sdkwork-drive-pc-file-preview';
import { SpaceFileBrowser } from '../src/space-browser/SpaceFileBrowser';
import type {
  SpaceBrowserDataSource,
  SpaceBrowserNode,
  SpaceBrowserPreviewPort,
} from '../src/space-browser/types';

const SPACE = {
  id: 'space-001',
  displayName: 'Team Space',
  spaceType: 'team',
  ownerSubjectType: 'team',
  ownerSubjectId: 'team-001',
};

const MARKDOWN_FILE: SpaceBrowserNode = {
  id: 'file-notes',
  spaceId: 'space-001',
  spaceName: 'Team Space',
  spaceType: 'team',
  parentNodeId: null,
  nodeType: 'file',
  nodeName: 'notes.md',
  filePath: 'notes.md',
  fileExtension: 'md',
  contentType: 'text/markdown',
  contentTypeGroup: 'text',
  contentLength: '42',
  lifecycleStatus: 'active',
  version: '1',
  ownerSubjectType: 'team',
  ownerSubjectId: 'team-001',
  createdBy: 'user-001',
  updatedBy: 'user-001',
  createdAt: '2026-11-14T00:00:00Z',
  updatedAt: '2026-11-14T00:00:00Z',
};

const LIST: SpaceBrowserDataSource = {
  listNodes: async () => ({ items: [MARKDOWN_FILE], total: 1 }),
};

afterEach(() => cleanup());

function renderBrowser(preview?: SpaceBrowserPreviewPort) {
  render(
    <LanguageProvider defaultLanguage="en-US" resolveHostLanguage={() => 'en-US'}>
      <SpaceFileBrowser dataSource={LIST} preview={preview} space={SPACE} />
    </LanguageProvider>,
  );
}

describe('SpaceFileBrowser preview', () => {
  it('renders the file through the injected preview channel instead of the metadata dialog', async () => {
    const createResource = vi.fn(
      (): FilePreviewResource => ({
        name: 'notes.md',
        contentType: 'text/markdown',
        sizeBytes: 42,
        readText: async () => '# Team notes\n\n- one\n- two',
      }),
    );

    renderBrowser({ createResource });

    fireEvent.click(await screen.findByRole('row', { name: /notes\.md/ }));

    // Markdown 由共享预览包渲染：标题成为真实 heading，而不是一段原文。
    expect(await screen.findByRole('heading', { level: 1, name: 'Team notes' })).toBeDefined();
    expect(screen.queryByText('File details')).toBeNull();
    expect(createResource).toHaveBeenCalledTimes(1);
  });

  it('falls back to the metadata dialog when no preview channel is injected', async () => {
    renderBrowser();

    fireEvent.click(await screen.findByRole('row', { name: /notes\.md/ }));

    expect(await screen.findByRole('dialog')).toBeDefined();
    expect(screen.getByText('File details')).toBeDefined();
  });
});
