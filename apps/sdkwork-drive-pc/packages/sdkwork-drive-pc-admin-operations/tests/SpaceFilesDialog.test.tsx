/* @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from 'sdkwork-drive-pc-commons';
import { SpaceFilesDialog } from '../src/space-browser/SpaceFilesDialog';
import type { SpaceBrowserDataSource, SpaceBrowserNode } from '../src/space-browser/types';

const SPACE = {
  id: 'space-001',
  displayName: 'Team Space',
  spaceType: 'team',
  ownerSubjectType: 'team',
  ownerSubjectId: 'team-001',
};

const FILE: SpaceBrowserNode = {
  id: 'file-report',
  spaceId: 'space-001',
  spaceName: 'Team Space',
  spaceType: 'team',
  parentNodeId: null,
  nodeType: 'file',
  nodeName: 'report.pdf',
  filePath: 'report.pdf',
  fileExtension: 'pdf',
  contentType: 'application/pdf',
  contentTypeGroup: 'document',
  contentLength: '2048',
  lifecycleStatus: 'active',
  version: '1',
  ownerSubjectType: 'team',
  ownerSubjectId: 'team-001',
  createdBy: 'user-001',
  updatedBy: 'user-001',
  createdAt: '2026-11-14T00:00:00Z',
  updatedAt: '2026-11-14T01:00:00Z',
};

afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
});

describe('SpaceFilesDialog', () => {
  it('renders the space browser full-screen and closes on Escape', async () => {
    const dataSource: SpaceBrowserDataSource = {
      listNodes: vi.fn(async () => ({ items: [FILE], total: 1 })),
    };
    const onClose = vi.fn();

    render(
      <LanguageProvider defaultLanguage="en-US" resolveHostLanguage={() => 'en-US'}>
        <SpaceFilesDialog
          dataSource={dataSource}
          onClose={onClose}
          space={SPACE}
        />
      </LanguageProvider>,
    );

    const dialog = await screen.findByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    // The bar names the space and the sidebar repeats it as the navigation
    // root; both are intentional.
    expect(screen.getAllByText('Team Space').length).toBeGreaterThan(0);
    await screen.findByRole('row', { name: /report\.pdf/ });
    // Background scrolling is locked while the inspector is open.
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes from the header button', async () => {
    const onClose = vi.fn();
    render(
      <LanguageProvider defaultLanguage="en-US" resolveHostLanguage={() => 'en-US'}>
        <SpaceFilesDialog
          dataSource={{ listNodes: vi.fn(async () => ({ items: [], total: 0 })) }}
          onClose={onClose}
          space={SPACE}
        />
      </LanguageProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
