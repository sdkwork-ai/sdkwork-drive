/* @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  downloadPresignedGrant,
  LARGE_DOWNLOAD_NAVIGATION_BYTES,
} from './presignedDownload';

const grant = {
  url: 'https://bucket.example.com/object?sig=1',
  method: 'GET',
  headers: { 'x-cos-security-token': 'token' },
};

describe('downloadPresignedGrant', () => {
  let clicked: HTMLAnchorElement[];

  beforeEach(() => {
    vi.useFakeTimers();
    clicked = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this);
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fetches the signed url with its headers and saves the blob under the requested name', async () => {
    const blob = new Blob(['payload']);
    const fetchMock = vi.fn(async () => ({ ok: true, blob: async () => blob }));
    const createObjectURL = vi.fn(() => 'blob:download');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    await downloadPresignedGrant(grant, 'report.pdf');

    expect(fetchMock).toHaveBeenCalledWith(grant.url, {
      method: 'GET',
      headers: grant.headers,
    });
    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(clicked).toHaveLength(1);
    expect(clicked[0].href).toBe('blob:download');
    expect(clicked[0].download).toBe('report.pdf');

    vi.advanceTimersByTime(60_000);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:download');
  });

  it('falls back to navigating the signed url when the vendor bucket blocks CORS', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('cors'))));
    vi.stubGlobal('URL', { createObjectURL: vi.fn(), revokeObjectURL: vi.fn() });

    await downloadPresignedGrant(grant, 'report.pdf');

    expect(clicked).toHaveLength(1);
    expect(clicked[0].href).toBe(grant.url);
    expect(clicked[0].download).toBe('report.pdf');
    expect(clicked[0].target).toBe('_blank');
  });

  it('rejects a grant without a url instead of navigating an empty anchor', async () => {
    await expect(
      downloadPresignedGrant({ ...grant, url: '' }, 'report.pdf'),
    ).rejects.toThrow('presigned download grant carries no url');
  });

  it('navigates directly for very large objects instead of buffering them in memory', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('URL', { createObjectURL: vi.fn(), revokeObjectURL: vi.fn() });

    await downloadPresignedGrant(grant, 'backup.tar', {
      sizeBytes: LARGE_DOWNLOAD_NAVIGATION_BYTES + 1,
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(clicked).toHaveLength(1);
    expect(clicked[0].href).toBe(grant.url);
    expect(clicked[0].target).toBe('_blank');
  });
});
