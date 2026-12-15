import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { DriveUploadImageController, type DriveUploadImageService, type DriveUploadImageValue } from '@sdkwork/drive-upload-image-core';
import { DriveUploadImage } from './DriveUploadImage';

afterEach(cleanup);

describe('controlled image previews', () => {
  it('keeps the local preview while accepting two consecutive same-file uploads', async () => {
    let sequences = 0;
    const upload = vi.fn(async ({ file, onProgress }: Parameters<DriveUploadImageService['upload']>[0]): Promise<DriveUploadImageValue> => {
      sequences += 1;
      onProgress?.({ percent: 100 });
      return {
        id: `node-${sequences}`, uri: `drive://spaces/space-1/nodes/node-${sequences}`, source: 'drive',
        metadata: { drive: { nodeId: `node-${sequences}`, spaceId: 'space-1', contentType: file.type ?? 'image/png', contentLength: String(file.size), originalFileName: file.name ?? 'icon.png' } },
        fileName: file.name, contentType: file.type, sizeBytes: file.size,
      };
    });
    const resolvePreview = vi.fn(async () => 'blob:https://preview.invalid/brand');
    const service = { upload, resolvePreview };
    const controller = new DriveUploadImageController({ service, maxFiles: 1, maxSizeBytes: 1024 * 1024, resolveAppResourceId: () => 'site-settings-brand' });
    const previewUrls = { createObjectUrl: () => 'blob:https://preview.invalid/brand', revokeObjectUrl: vi.fn() };
    function Host() {
      const [value, setValue] = React.useState<DriveUploadImageValue | undefined>();
      return <><DriveUploadImage service={service} controller={controller} previewUrls={previewUrls} value={value} onChange={(next) => setValue(next ?? undefined)} /><span data-testid="value">{value?.uri ?? ''}</span></>;
    }
    render(<Host />);
    try {
      const file = { name: 'logo.png', type: 'image/png', size: 3, async arrayBuffer() { return Uint8Array.from([1,2,3]).buffer; } } as unknown as File;
      await controller.addFiles([file]);
      await waitFor(() => { const uri=controller.getValues()[0]?.uri; const diagnostics=JSON.stringify({uri,items:controller.getSnapshot().items.map(i=>({status:i.status,error:i.errorMessage,rejection:i.rejectionCode})),calls:upload.mock.calls.length}); expect(diagnostics).toContain('uri":"drive://spaces/space-1/nodes/node-1'); });
      const firstUri=controller.getValues()[0]!.uri;
      await controller.addFiles([file]);
      await waitFor(() => expect(upload).toHaveBeenCalledTimes(2));
      expect(controller.getValues()[0]?.uri).not.toBe(firstUri);
      expect(resolvePreview).not.toHaveBeenCalled();
      expect(Array.from(document.querySelectorAll('img')).every(img=>img.getAttribute('src')==='blob:https://preview.invalid/brand')).toBe(true);
    } finally {controller.destroy();}
  });
});
