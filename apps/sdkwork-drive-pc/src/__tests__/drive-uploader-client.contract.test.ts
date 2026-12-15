import { describe, expect, it, vi } from 'vitest';
import {
  createDriveUploaderClient,
  type DriveUploaderTransport,
} from '@sdkwork/drive-app-sdk';
import {
  DRIVE_PC_EDITOR_DOCUMENT_UPLOAD,
  DRIVE_PC_FILE_BROWSER_ENTRY_UPLOAD,
} from 'sdkwork-drive-pc-core';

const AMBIENT_CALLER_IDENTITY_FIELDS = [
  'tenantId',
  'organizationId',
  'userId',
  'anonymousId',
  'operatorId',
  'appId',
] as const;

function expectBusinessOnlyRequest(body: object): void {
  for (const field of AMBIENT_CALLER_IDENTITY_FIELDS) {
    expect(body).not.toHaveProperty(field);
  }
}

function createReplacementTransport(): {
  transport: DriveUploaderTransport;
  calls: string[];
} {
  const calls: string[] = [];
  const transport: DriveUploaderTransport = {
    drive: {
      uploader: {
        uploads: {
          create: vi.fn(),
          parts: {
            update: vi.fn(),
          },
        },
      },
      uploadSessions: {
        create: vi.fn(async (body) => {
          calls.push('uploadSessions.create');
          expectBusinessOnlyRequest(body);
          return {
            id: body.sessionId,
            tenantId: 'tenant-001',
            spaceId: body.spaceId,
            nodeId: body.nodeId,
            bucket: 'bucket-001',
            objectKey: 'objects/replacement',
            idempotencyKey: body.idempotencyKey,
            state: 'created' as const,
            expiresAtEpochMs: body.expiresAtEpochMs,
            version: '1',
            storageProviderId: 'provider-001',
            storageUploadId: 'storage-upload-replacement',
          };
        }),
        parts: {
          update: vi.fn(async (_uploadSessionId, partNo) => {
            calls.push('uploadSessions.parts.update');
            return {
              uploadUrl: `https://storage.example.test/replacement/${partNo}`,
              method: 'PUT' as const,
              headers: {
                'x-sdkwork-drive': 'replacement',
              },
              partNo,
              uploadId: 'storage-upload-replacement',
              expiresAtEpochMs: '1800000000000',
            };
          }),
        },
        complete: vi.fn(async (uploadSessionId, body) => {
          calls.push('uploadSessions.complete');
          expectBusinessOnlyRequest(body);
          return {
            id: uploadSessionId,
            tenantId: 'tenant-001',
            spaceId: 'my-storage',
            nodeId: 'file-001',
            bucket: 'bucket-001',
            objectKey: 'objects/replacement',
            state: 'completed' as const,
            expiresAtEpochMs: '1800000000000',
            version: '2',
            storageProviderId: 'provider-001',
            storageUploadId: body.uploadId || 'storage-upload-replacement',
          };
        }),
        abort: vi.fn(async (uploadSessionId, body) => {
          calls.push('uploadSessions.abort');
          expectBusinessOnlyRequest(body);
          return {
            id: uploadSessionId,
            tenantId: 'tenant-001',
            spaceId: 'my-storage',
            nodeId: 'file-001',
            bucket: 'bucket-001',
            objectKey: 'objects/replacement',
            state: 'aborted' as const,
            expiresAtEpochMs: '1800000000000',
            version: '1',
            storageProviderId: 'provider-001',
            storageUploadId: 'storage-upload-replacement',
          };
        }),
      },
    },
  };
  return { transport, calls };
}

describe('Drive uploader composed client contract', () => {
  it('reuses uploaded parts from prior attempts when the upload session is stable', async () => {
    const calls: string[] = [];
    const transport: DriveUploaderTransport = {
      drive: {
        uploader: {
          uploads: {
            create: vi.fn(async (body) => {
              calls.push('uploader.uploads.create');
              expectBusinessOnlyRequest(body);
              return {
                uploadItem: {
                  id: body.nowEpochMs === '1700000000000' ? 'upload-item-a' : 'upload-item-b',
                  taskId: body.taskId,
                  tenantId: 'tenant-001',
                  userId: 'user-001',
                  actorType: 'user',
                  actorId: 'actor-001',
                  appId: 'drive-pc',
                  appResourceType: body.appResourceType,
                  appResourceId: body.appResourceId,
                  scene: body.scene,
                  source: body.source,
                  uploadProfileCode: body.uploadProfileCode,
                  contentTypeGroup: 'document',
                  fileFingerprint: body.fileFingerprint,
                  spaceId: body.spaceId,
                  nodeId: 'file-001',
                  uploadSessionId: 'upload-stable',
                  storageUploadId: 'storage-upload-stable',
                  originalFileName: body.originalFileName,
                  contentType: body.contentType,
                  contentLength: body.contentLength,
                  chunkSizeBytes: body.chunkSizeBytes,
                  totalParts: '2',
                  uploadedPartsCount: '0',
                  uploadedBytes: '0',
                  status: 'prepared',
                  retentionMode: 'long_term',
                  cleanupStatus: 'active',
                  postProcessStatus: 'not_required',
                },
                uploadSession: {
                  id: 'upload-stable',
                  tenantId: 'tenant-001',
                  spaceId: body.spaceId,
                  nodeId: 'file-001',
                  bucket: 'bucket-001',
                  objectKey: 'objects/upload-stable',
                  state: 'created' as const,
                  storageProviderId: 'provider-001',
                  storageUploadId: 'storage-upload-stable',
                  expiresAtEpochMs: '1800000000000',
                  version: '1',
                },
              };
            }),
            parts: {
              update: vi.fn(async (_uploadItemId, partNo) => {
                calls.push(`uploader.uploads.parts.update:${partNo}`);
                return { id: `part-${partNo}`, status: 'uploaded' } as any;
              }),
            },
          },
        },
        uploadSessions: {
          create: vi.fn() as any,
          parts: {
            update: vi.fn(async (_uploadSessionId, partNo) => {
              calls.push(`uploadSessions.parts.update:${partNo}`);
              return {
                uploadUrl: `https://storage.example.test/upload/${partNo}`,
                method: 'PUT' as const,
                headers: {},
                partNo,
                uploadId: 'storage-upload-stable',
                expiresAtEpochMs: '1800000000000',
              };
            }),
          },
          complete: vi.fn(async () => {
            calls.push('complete');
            return { id: 'upload-stable', state: 'completed' } as any;
          }),
          abort: vi.fn(async () => {
            calls.push('abort');
            return { id: 'upload-stable', state: 'aborted' } as any;
          }),
        },
      },
    };

    const uploadedPartsByAttempt: Array<number[]> = [];
    const uploadFetch = vi.fn<typeof fetch>(async (_url, init) => {
      const body = init?.body as Blob;
      uploadedPartsByAttempt.at(-1)?.push(body.size);
      return new Response('', { status: 200, headers: { ETag: `"etag-${body.size}"` } });
    });

    const stateStore = {
      snapshot: undefined as any,
      async get() {
        return this.snapshot;
      },
      async put(snapshot: any) {
        this.snapshot = snapshot;
      },
      async clear() {
        this.snapshot = undefined;
      },
    };
    const client = createDriveUploaderClient({ transport, uploadFetch, stateStore: stateStore as any, defaultChunkSizeBytes: 5 });

    // Attempt 1: fail after part 1 uploaded.
    uploadedPartsByAttempt.push([]);
    let attempt1Call = 0;
    uploadFetch.mockImplementation(async (_url, init) => {
      const body = init?.body as Blob;
      uploadedPartsByAttempt.at(-1)?.push(body.size);
      attempt1Call += 1;
      return attempt1Call === 1
        ? new Response('', { status: 200, headers: { ETag: '"etag-1"' } })
        : new Response('', { status: 503 });
    });
    await expect(client.upload({
      file: new File([new Uint8Array(10)], 'split.txt', { type: 'text/plain' }),
      appResourceType: DRIVE_PC_FILE_BROWSER_ENTRY_UPLOAD.appResourceType,
      appResourceId: 'my-storage',
      spaceId: 'my-storage',
      nowEpochMs: '1700000000000',
    })).rejects.toThrow(/503/);

    // Attempt 2: should skip part 1 and only upload part 2.
    uploadedPartsByAttempt.push([]);
    uploadFetch.mockImplementation(async (_url, init) => {
      const body = init?.body as Blob;
      uploadedPartsByAttempt.at(-1)?.push(body.size);
      return new Response('', { status: 200, headers: { ETag: `"etag-${body.size}"` } });
    });
    await client.upload({
      file: new File([new Uint8Array(10)], 'split.txt', { type: 'text/plain' }),
      appResourceType: DRIVE_PC_FILE_BROWSER_ENTRY_UPLOAD.appResourceType,
      appResourceId: 'my-storage',
      spaceId: 'my-storage',
      nowEpochMs: '1700000000001',
    });

    expect(uploadedPartsByAttempt[0]).toEqual([5, 5]);
    expect(uploadedPartsByAttempt[1]).toEqual([5]);
    expect(calls).toContain('complete');
  });

  it('starts fresh Drive sessions for repeated selections without losing retry resumption', async () => {
    const tasks: string[] = [];
    const sessions = new Map<string, string>();
    let uploads = 0;
    const transport: DriveUploaderTransport = {
      drive: {
        uploader: {
          uploads: {
            create: vi.fn(async (body) => {
              const taskId = body.taskId ?? '';
              tasks.push(taskId);
              let sessionId = sessions.get(taskId);
              if (sessionId && uploads > sessions.size) {
                throw new Error('upload session cannot be modified from completed state');
              }
              sessionId ??= `upload-${sessions.size + 1}`;
              sessions.set(taskId, sessionId);
              uploads += 1;
              return {
                uploadItem: {
                  id: `item-${uploads}`, taskId, actorType: 'user', actorId: 'actor-001',
                  appId: 'test', appResourceType: body.appResourceType, appResourceId: body.appResourceId,
                  uploadProfileCode: body.uploadProfileCode, fileFingerprint: body.fileFingerprint,
                  spaceId: 'space-1', nodeId: `node-${sessionId}`, uploadSessionId: sessionId,
                  storageUploadId: 'storage-upload', originalFileName: body.originalFileName,
                  contentType: body.contentType, contentTypeGroup: 'image', contentLength: body.contentLength,
                  chunkSizeBytes: body.chunkSizeBytes, totalParts: '1', uploadedPartsCount: '0',
                  uploadedBytes: '0', status: 'prepared', retentionMode: 'long_term', cleanupStatus: 'active',
                  postProcessStatus: 'not_required',
                },
                uploadSession: {
                  id: sessionId, spaceId: body.spaceId, nodeId: `node-${sessionId}`, bucket: 'bucket',
                  objectKey: `objects/${sessionId}`, state: 'created', storageUploadId: 'storage-upload',
                  expiresAtEpochMs: '1800000000000', version: '1',
                } as any,
              };
            }),
            parts: { update: vi.fn(async () => ({ id: 'part-1', status: 'uploaded' }) as any) },
          },
        },
        uploadSessions: {
          create: vi.fn() as any,
          parts: {
            update: vi.fn(async (sessionId, partNo) => {

              return {
                uploadUrl: `https://storage.example.test/${sessionId}/${partNo}`, method: 'PUT',
                headers: {}, partNo, uploadId: 'storage-upload', expiresAtEpochMs: '1800000000000',
              };
            }),
          },
          complete: vi.fn(async (sessionId) => ({ id: sessionId, state: 'completed' }) as any),
          abort: vi.fn(async (sessionId) => ({ id: sessionId, state: 'aborted' }) as any),
        },
      },
    };
    const states = new Map<string, { taskId: string; uploadItemId: string; uploadSessionId: string; storageUploadId: string; uploadedParts: []; updatedAtEpochMs: number }>();
    const stateStore = {
      get: vi.fn(async (taskId: string) => states.get(taskId)),
      put: vi.fn(async (state: typeof states extends Map<string, infer T> ? T : never) => { states.set(state.taskId, state); }),
      clear: vi.fn(async (taskId: string) => { states.delete(taskId); }),
    };
    const client = createDriveUploaderClient({ transport, uploadFetch: vi.fn<typeof fetch>(async () => new Response('', {
      status: 200, headers: { ETag: '"etag"' },
    })), stateStore, defaultChunkSizeBytes: 5 });
    const request = () => ({
      file: new File(['same image bytes'], 'logo.png', { type: 'image/png' }),
      appResourceType: 'site.asset', appResourceId: 'site-logo', uploadProfileCode: 'image' as const,
    });

    const first = await client.uploadImage(request());
    expect(stateStore.clear).toHaveBeenCalledWith(tasks[0]);
    await expect(client.uploadImage({ ...request(), taskId: tasks[0] })).rejects.toThrow('cannot be modified from completed state');

    const second = await client.uploadImage(request());
    expect(second.uploadSession.id).not.toBe(first.uploadSession.id);
    expect(tasks[1]).not.toBe(tasks[0]);
    expect(stateStore.get).toHaveBeenCalledWith(tasks[1]);

    // Preserve resuming an explicitly supplied or unfinished task after the new selection.
    const third = await client.uploadImage({ ...request(), taskId: tasks[0] });
    expect(third.uploadSession.id).toBe(first.uploadSession.id);
    expect(tasks[2]).toBe(tasks[0]);
    expect(stateStore.get).toHaveBeenCalledWith(tasks[0]);

    // Normal re-selection always gets an independent identity after intervening explicit retries.
    const fourth = await client.uploadImage(request());
    expect(tasks[3]).not.toBe(tasks[0]);
    expect(tasks[3]).not.toBe(tasks[1]);
    expect(fourth.uploadSession.id).not.toBe(second.uploadSession.id);
    expect(stateStore.get).toHaveBeenCalledWith(tasks[3]);
  });

  it('resumes an unfinished upload by its persisted implicit task ID', async () => {
    const states = new Map<string, { taskId: string; uploadItemId: string; uploadSessionId: string; storageUploadId: string; uploadedParts: Array<{ partNo: number; etag: string; offsetBytes: number; sizeBytes: number }>; updatedAtEpochMs: number }>();
    const stateStore = {
      get: vi.fn(async (taskId: string) => states.get(taskId)),
      put: vi.fn(async (state: typeof states extends Map<string, infer T> ? T : never) => { states.set(state.taskId, state); }),
      clear: vi.fn(async (taskId: string) => { states.delete(taskId); }),
    };
    const tasks: string[] = [];
    let complete = vi.fn(async (sessionId: string) => ({ id: sessionId, state: 'completed' }) as any);
    const transport: DriveUploaderTransport = {
      drive: {
        uploader: {
          uploads: {
            create: vi.fn(async (body) => {
              tasks.push(body.taskId ?? '');
              return {
                uploadItem: {
                  id: 'upload-item-1', taskId: body.taskId ?? '', actorType: 'user', actorId: 'actor-001', appId: 'test',
                  appResourceType: body.appResourceType, appResourceId: body.appResourceId, originalFileName: body.originalFileName,
                  uploadProfileCode: body.uploadProfileCode, fileFingerprint: body.fileFingerprint, contentType: body.contentType,
                  contentTypeGroup: 'image', contentLength: body.contentLength, chunkSizeBytes: body.chunkSizeBytes,
                  spaceId: 'space-1', nodeId: 'node-1', uploadSessionId: 'upload-1', storageUploadId: 'storage-1',
                  status: 'prepared', postProcessStatus: 'not_required', uploadedPartsCount: states.get(body.taskId ?? '')?.uploadedParts.length ?? 0,
                   totalParts: body.chunkSizeBytes === '5' ? '2' : '1',
                } as any,
              };
            }),
            parts: { update: vi.fn(async () => ({ id: 'part-1', status: 'uploaded' }) as any) },
          },
        },
        uploadSessions: {
          create: vi.fn() as any,
          parts: { update: vi.fn(async (_id, partNo) => ({
            uploadId: 'storage-1', uploadUrl: `https://storage.example.test/part-${partNo}`,
            partNo, method: 'PUT', headers: {}, expiresAtEpochMs: '1800000000000',
          })) },
          complete,
          abort: vi.fn(),
        },
      },
    };
    const uploadFetch = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('', { status: 200, headers: { ETag: '"first"' } }))
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response('', { status: 200, headers: { ETag: '"second"' } }));
    const client = createDriveUploaderClient({ transport, uploadFetch, stateStore, defaultChunkSizeBytes: 5 });
    const request = () => ({
      file: new File(['0123456789'], 'same.png', { type: 'image/png' }),
      appResourceType: 'site.asset', appResourceId: 'site-logo', uploadProfileCode: 'image' as const,
    });
    await expect(client.uploadImage(request())).rejects.toThrow('503');
    const retry = { ...request(), taskId: tasks[0] };
    complete.mockRejectedValueOnce(new Error('retry completion failed'));
    await expect(client.uploadImage(retry)).rejects.toThrow('retry completion failed');
    expect(uploadFetch).toHaveBeenCalledTimes(3);
    expect(stateStore.get).toHaveBeenCalledWith(tasks[0]);
    expect(stateStore.put).toHaveBeenLastCalledWith(expect.objectContaining({ taskId: tasks[0], uploadedParts: [expect.objectContaining({ partNo: 1, etag: '"first"', sizeBytes: 5 }), expect.objectContaining({ partNo: 2, etag: '"second"', sizeBytes: 5 })] }));
    uploadFetch.mockResolvedValueOnce(new Response('', { status: 200, headers: { ETag: '"second"' } }));
    const resumed = await client.uploadImage(retry);
    expect(resumed.uploadSession.state).toBe('completed');
    expect(uploadFetch).toHaveBeenCalledTimes(3);
    expect(transport.drive.uploadSessions.parts.update).toHaveBeenCalledTimes(2);
    expect(stateStore.clear).toHaveBeenCalledWith(tasks[0]);
  });

  it('replaces existing node content inside the composed SDK boundary', async () => {
    const { transport, calls } = createReplacementTransport();
    const uploadFetch = vi.fn<typeof fetch>(async () =>
      new Response('', {
        status: 200,
        headers: {
          ETag: '"etag-replacement"',
        },
      }),
    );
    const client = createDriveUploaderClient({ transport, uploadFetch });

    const result = await client.replaceNodeContent({
      file: new File(['# Updated\n'], 'Roadmap.md', { type: 'text/markdown' }),
      spaceId: 'my-storage',
      nodeId: 'file-001',
      appResourceType: DRIVE_PC_EDITOR_DOCUMENT_UPLOAD.appResourceType,
      appResourceId: 'file-001',
      scene: DRIVE_PC_EDITOR_DOCUMENT_UPLOAD.scene,
      source: DRIVE_PC_EDITOR_DOCUMENT_UPLOAD.source,
      uploadProfileCode: 'text',
      originalFileName: 'Roadmap.md',
      contentType: 'text/markdown',
      nowEpochMs: '1800000000000',
    });

    expect(calls).toEqual([
      'uploadSessions.create',
      'uploadSessions.parts.update',
      'uploadSessions.complete',
    ]);
    expect(transport.drive.uploadSessions.create).toHaveBeenCalledWith(expect.objectContaining({
      spaceId: 'my-storage',
      nodeId: 'file-001',
    }), expect.any(Object));
    expect(uploadFetch).toHaveBeenCalledWith(
      'https://storage.example.test/replacement/1',
      expect.objectContaining({
        method: 'PUT',
        headers: {
          'x-sdkwork-drive': 'replacement',
        },
        body: expect.any(Blob),
      }),
    );
    expect(transport.drive.uploadSessions.complete).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        uploadId: 'storage-upload-replacement',
        contentType: 'text/markdown',
        contentLength: '10',
        checksumSha256Hex: 'sha256:ff5ae8bf981b37541f866f85b80010440b7349a1bc57cd83c79c0b2be12cc04b',
        parts: [
          {
            partNo: 1,
            etag: '"etag-replacement"',
          },
        ],
      }),
      expect.any(Object),
    );
    expect(result.uploadSession.state).toBe('completed');
    expect(result.parts).toEqual([
      {
        partNo: 1,
        etag: '"etag-replacement"',
        offsetBytes: 0,
        sizeBytes: 10,
      },
    ]);
  });

  it('aborts replacement sessions inside the composed SDK when provider upload fails', async () => {
    const { transport, calls } = createReplacementTransport();
    const client = createDriveUploaderClient({
      transport,
      uploadFetch: vi.fn<typeof fetch>(async () => new Response('', { status: 503 })),
    });

    await expect(client.replaceNodeContent({
      file: new File(['# Updated\n'], 'Roadmap.md', { type: 'text/markdown' }),
      spaceId: 'my-storage',
      nodeId: 'file-001',
      appResourceType: DRIVE_PC_EDITOR_DOCUMENT_UPLOAD.appResourceType,
      appResourceId: 'file-001',
      originalFileName: 'Roadmap.md',
      contentType: 'text/markdown',
      nowEpochMs: '1800000000000',
    })).rejects.toThrow('Drive uploader signed upload failed with HTTP 503.');

    expect(calls).toEqual([
      'uploadSessions.create',
      'uploadSessions.parts.update',
      'uploadSessions.abort',
    ]);
    expect(transport.drive.uploadSessions.abort).toHaveBeenCalledWith(
      expect.any(String),
      {},
      expect.any(Object),
    );
  });

  it('aborts prepared upload sessions inside the composed SDK when provider upload fails', async () => {
    const { transport, calls } = createReplacementTransport();
    transport.drive.uploader.uploads.create = vi.fn(async (body) => {
      calls.push('uploader.uploads.create');
      expectBusinessOnlyRequest(body);
      return {
        uploadItem: {
          id: body.id || 'upload-item-failed',
          taskId: body.taskId || 'task-failed',
          tenantId: 'tenant-001',
          userId: 'user-001',
          actorType: 'user',
          actorId: 'actor-001',
          appId: 'drive-pc',
          appResourceType: body.appResourceType,
          appResourceId: body.appResourceId,
          scene: body.scene,
          source: body.source,
          uploadProfileCode: body.uploadProfileCode,
          contentTypeGroup: 'document',
          fileFingerprint: body.fileFingerprint,
          spaceId: body.spaceId,
          nodeId: 'file-failed',
          uploadSessionId: 'upload-failed',
          storageUploadId: 'storage-upload-failed',
          originalFileName: body.originalFileName,
          contentType: body.contentType,
          contentLength: body.contentLength,
          chunkSizeBytes: body.chunkSizeBytes,
          totalParts: '1',
          uploadedPartsCount: '0',
          uploadedBytes: '0',
          status: 'prepared',
          retentionMode: 'long_term',
          cleanupStatus: 'active',
          postProcessStatus: 'not_required',
        },
        uploadSession: {
          id: 'upload-failed',
          tenantId: 'tenant-001',
          spaceId: body.spaceId,
          nodeId: 'file-failed',
          bucket: 'bucket-001',
          objectKey: 'objects/upload-failed',
          state: 'created' as const,
          storageProviderId: 'provider-001',
          storageUploadId: 'storage-upload-failed',
          expiresAtEpochMs: '1800000000000',
          version: '1',
        },
      };
    });
    transport.drive.uploadSessions.parts.update = vi.fn(async (_uploadSessionId, partNo) => {
      calls.push('uploadSessions.parts.update');
      return {
        uploadUrl: `https://storage.example.test/upload-failed/${partNo}`,
        method: 'PUT' as const,
        headers: {},
        partNo,
        uploadId: 'storage-upload-failed',
        expiresAtEpochMs: '1800000000000',
      };
    });
    const client = createDriveUploaderClient({
      transport,
      uploadFetch: vi.fn<typeof fetch>(async () => new Response('', { status: 503 })),
    });

    await expect(client.upload({
      file: new File(['hello'], 'Roadmap.pdf', { type: 'application/pdf' }),
      appResourceType: DRIVE_PC_FILE_BROWSER_ENTRY_UPLOAD.appResourceType,
      appResourceId: 'my-storage',
      scene: DRIVE_PC_FILE_BROWSER_ENTRY_UPLOAD.scene,
      source: DRIVE_PC_FILE_BROWSER_ENTRY_UPLOAD.source,
      originalFileName: 'Roadmap.pdf',
      contentType: 'application/pdf',
      spaceId: 'my-storage',
      nowEpochMs: '1800000000000',
    })).rejects.toThrow('Drive uploader signed upload failed with HTTP 503.');

    expect(calls).toEqual([
      'uploader.uploads.create',
      'uploadSessions.parts.update',
    ]);
    expect(transport.drive.uploadSessions.abort).not.toHaveBeenCalled();
  });

  it('plans multipart replacement uploads inside the composed SDK boundary', async () => {
    const { transport, calls } = createReplacementTransport();
    const uploadedBodies: string[] = [];
    const client = createDriveUploaderClient({
      transport,
      defaultChunkSizeBytes: 5,
      uploadFetch: vi.fn<typeof fetch>(async (url, init) => {
        const body = init?.body as Blob;
        uploadedBodies.push(new TextDecoder().decode(await body.arrayBuffer()));
        return new Response('', {
          status: 200,
          headers: {
            ETag: `"etag-${String(url).slice(-1)}"`,
          },
        });
      }),
    });

    const result = await client.replaceNodeContent({
      file: new File(['0123456789'], 'split.txt', { type: 'text/plain' }),
      spaceId: 'my-storage',
      nodeId: 'file-001',
      appResourceType: DRIVE_PC_EDITOR_DOCUMENT_UPLOAD.appResourceType,
      appResourceId: 'file-001',
      originalFileName: 'split.txt',
      contentType: 'text/plain',
      nowEpochMs: '1800000000000',
    });

    expect(calls).toEqual([
      'uploadSessions.create',
      'uploadSessions.parts.update',
      'uploadSessions.parts.update',
      'uploadSessions.complete',
    ]);
    expect(uploadedBodies).toEqual(['01234', '56789']);
    expect(transport.drive.uploadSessions.parts.update).toHaveBeenNthCalledWith(
      1,
      expect.any(String),
      1,
      expect.any(Object),
      expect.any(Object),
    );
    expect(transport.drive.uploadSessions.parts.update).toHaveBeenNthCalledWith(
      2,
      expect.any(String),
      2,
      expect.any(Object),
      expect.any(Object),
    );
    expect(result.parts).toEqual([
      {
        partNo: 1,
        etag: '"etag-1"',
        offsetBytes: 0,
        sizeBytes: 5,
      },
      {
        partNo: 2,
        etag: '"etag-2"',
        offsetBytes: 5,
        sizeBytes: 5,
      },
    ]);
    expect(transport.drive.uploadSessions.complete).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        parts: [
          {
            partNo: 1,
            etag: '"etag-1"',
          },
          {
            partNo: 2,
            etag: '"etag-2"',
          },
        ],
      }),
      expect.any(Object),
    );
  });
});
