/* @vitest-environment jsdom */

import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from 'sdkwork-drive-pc-commons';
import type { DownloadJob } from 'sdkwork-drive-pc-types';
import { TransferPage } from './TransferPage';

afterEach(cleanup);

function job(overrides: Partial<DownloadJob> & Pick<DownloadJob, 'id' | 'fileName' | 'status'>): DownloadJob {
  return {
    fileId: `file-${overrides.id}`,
    fileType: 'file',
    totalSize: 1024,
    downloadedSize: 512,
    progress: 50,
    speed: '--',
    timeRemaining: '--',
    ...overrides,
  } as DownloadJob;
}

function renderPage(jobs: DownloadJob[]) {
  render(
    <LanguageProvider defaultLanguage="en-US">
      <TransferPage
        downloadJobs={jobs}
        setDownloadJobs={vi.fn()}
        onRetryJob={vi.fn()}
        onCancelJob={vi.fn()}
        onPauseJob={vi.fn()}
        onResumeJob={vi.fn()}
        onOpenDownload={vi.fn()}
      />
    </LanguageProvider>,
  );
}

describe('TransferPage', () => {
  it('keeps tabs and search in the top toolbar and drops the statistic cards', () => {
    renderPage([]);

    expect(screen.getByRole('tablist')).toBeTruthy();
    expect(screen.getByRole('searchbox')).toBeTruthy();
    expect(screen.queryByText('Transferred Volume')).toBeNull();
    expect(screen.queryByText('Connection Speed')).toBeNull();
    expect(screen.queryByText('Success Rate')).toBeNull();
    expect(screen.queryByText('Transfers Done')).toBeNull();
  });

  it('filters transfers by the selected tab', () => {
    renderPage([
      job({ id: 'completed', fileName: 'annual-report.pdf', status: 'completed' }),
      job({ id: 'failed', fileName: 'broken-download.zip', status: 'failed' }),
    ]);

    fireEvent.click(screen.getByRole('tab', { name: /^Completed/ }));

    expect(screen.queryByText('annual-report.pdf')).toBeTruthy();
    expect(screen.queryByText('broken-download.zip')).toBeNull();
  });

  it('offers a retry action on a failed transfer', () => {
    renderPage([job({ id: 'failed', fileName: 'broken-download.zip', status: 'failed' })]);

    expect(screen.getByRole('button', { name: 'Retry transfer' })).toBeTruthy();
  });

  it('shows the empty state when no transfers exist', () => {
    renderPage([]);

    expect(screen.getByText('No transfers yet')).toBeTruthy();
  });
});
