// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request, uploadImage } = vi.hoisted(() => ({
  request: vi.fn(),
  uploadImage: vi.fn(),
}));

vi.mock('sdkwork-drive-pc-core', () => ({
  useDriveRuntime: () => ({
    sdk: {
      app: {
        request,
        uploader: { uploadImage },
      },
    },
  }),
  DRIVE_PC_IMAGE_SCAN_UPLOAD_APP_RESOURCE_TYPE: 'drive.scan_upload',
  DRIVE_PC_IMAGE_SCAN_UPLOAD_SCENE: 'drive-scan-upload',
  DRIVE_PC_IMAGE_SCAN_UPLOAD_SOURCE: 'sdkwork-drive-pc',
}));

vi.mock('sdkwork-drive-pc-commons', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string; percent?: number }) =>
      (options?.defaultValue ?? key).replace('{{percent}}', String(options?.percent ?? '')),
  }),
}));

import { ScanUploadPage } from '../ScanUploadPage';

function renderPage(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <ScanUploadPage />
    </MemoryRouter>,
  );
}

describe('ScanUploadPage', () => {
  beforeEach(() => {
    request.mockReset();
    uploadImage.mockReset();
    request.mockResolvedValue({ maxImageBytes: '1048576' });
    uploadImage.mockResolvedValue({ uploadItem: { id: 'upload-1', nodeId: 'node-1' } });
    URL.createObjectURL = vi.fn(() => 'blob:preview') as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn() as unknown as typeof URL.revokeObjectURL;
  });

  it('claims the share link before uploading into the scanned folder', async () => {
    renderPage('/scan-upload?s=space-1&f=folder-1&t=token-1');

    const input = document.querySelector('input[type="file"]');
    expect(input).not.toBeNull();
    const file = new File([new Uint8Array(16)], 'photo.png', { type: 'image/png' });
    fireEvent.change(input as HTMLInputElement, { target: { files: [file] } });

    fireEvent.click(await screen.findByRole('button', { name: '上传' }));

    await waitFor(() => expect(uploadImage).toHaveBeenCalledTimes(1));
    const claimCall = request.mock.calls.find(([argument]) => argument.operationId === 'shareLinks.claim');
    expect(claimCall?.[0]?.pathParams).toEqual({ token: 'token-1' });
    expect(uploadImage.mock.calls[0][0]).toMatchObject({
      spaceId: 'space-1',
      parentNodeId: 'folder-1',
      shareToken: 'token-1',
      appResourceType: 'drive.scan_upload',
    });
    await screen.findByText('上传成功，请回到电脑端继续。');
  });

  it('rejects an image above the deployment limit without uploading', async () => {
    renderPage('/scan-upload?s=space-1&f=folder-1&t=token-1');

    await waitFor(() => expect(request).toHaveBeenCalled());
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const oversized = new File([new Uint8Array(2 * 1024 * 1024)], 'big.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [oversized] } });

    await screen.findByText('图片不能超过 1MB。');
    expect(uploadImage).not.toHaveBeenCalled();
  });

  it('renders the invalid-link state when the QR values are incomplete', async () => {
    renderPage('/scan-upload?s=space-1');

    await screen.findByText('二维码无效或已过期，请在电脑端重新发起。');
  });
});
