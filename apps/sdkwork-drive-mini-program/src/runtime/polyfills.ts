/**
 * Browser-runtime polyfills the generated SDKWork SDKs depend on.
 *
 * WeChat mini programs have neither `Blob` nor `fetch`. The Drive app SDK's
 * uploader builds a `Blob` per part and sends it through `fetch`, so the mini
 * program installs the two smallest compatible implementations here instead of
 * forking the uploader:
 *
 * - `Blob` keeps the part bytes and exposes `size` / `type` / `arrayBuffer()` /
 *   `slice()`, which is the subset the uploader reads.
 * - `fetch` maps onto `wx.request`, converting a `Blob` body to the raw
 *   `ArrayBuffer` that `wx.request` sends on a presigned PUT.
 */

import type { WxHost, WxRequestResult } from './wx';

type BlobPart = ArrayBuffer | Uint8Array | MiniBlob;

/** The `Blob` subset the Drive uploader reads. */
export class MiniBlob {
  readonly type: string;
  readonly size: number;
  private readonly bytes: Uint8Array;

  constructor(parts: BlobPart[] = [], options?: { type?: string }) {
    const chunks = parts.map((part) => {
      if (part instanceof MiniBlob) {
        return part.bytes;
      }
      if (part instanceof Uint8Array) {
        return part;
      }
      return new Uint8Array(part);
    });
    const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    this.bytes = merged;
    this.size = total;
    this.type = options?.type ?? '';
  }

  arrayBuffer(): Promise<ArrayBuffer> {
    return Promise.resolve(this.bytes.slice().buffer);
  }

  text(): Promise<string> {
    let text = '';
    for (const byte of this.bytes) {
      text += String.fromCharCode(byte);
    }
    return Promise.resolve(text);
  }

  slice(start = 0, end = this.size, type = ''): MiniBlob {
    const begin = Math.max(0, Math.min(start, this.size));
    const stop = Math.max(begin, Math.min(end, this.size));
    return new MiniBlob([this.bytes.slice(begin, stop)], { type: type || this.type });
  }
}

/** Install the `Blob` polyfill when the runtime does not provide one. */
export function installMiniBlob(): void {
  const scope = globalThis as { Blob?: unknown };
  if (scope.Blob === undefined) {
    scope.Blob = MiniBlob;
  }
}

interface MiniFetchInit {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  signal?: AbortSignal;
}

interface MiniFetchResponse {
  ok: boolean;
  status: number;
  statusText: string;
  url: string;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

function isBlob(value: unknown): value is MiniBlob {
  return value instanceof MiniBlob;
}

function responseFrom(url: string, result: WxRequestResult): MiniFetchResponse {
  const data = result.data;
  const header = result.header ?? {};
  return {
    ok: result.statusCode >= 200 && result.statusCode < 300,
    status: result.statusCode,
    statusText: '',
    url,
    headers: {
      get(name: string): string | null {
        const key = Object.keys(header).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
        return key === undefined ? null : header[key] ?? null;
      },
    },
    json: async () => (typeof data === 'string' ? JSON.parse(data) : data),
    text: async () => (typeof data === 'string' ? data : JSON.stringify(data ?? '')),
    arrayBuffer: async () => {
      if (data instanceof ArrayBuffer) {
        return data;
      }
      if (typeof data === 'string') {
        const encoded = new TextEncoder().encode(data);
        return encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength) as ArrayBuffer;
      }
      return new ArrayBuffer(0);
    },
  };
}

/** Install the `fetch` polyfill when the runtime does not provide one. */
export function installMiniFetch(host: WxHost): void {
  const scope = globalThis as { fetch?: unknown };
  if (typeof scope.fetch === 'function') {
    return;
  }
  scope.fetch = (input: string, init: MiniFetchInit = {}): Promise<MiniFetchResponse> => {
    const url = String(input);
    return new Promise<MiniFetchResponse>((resolve, reject) => {
      void (async () => {
        let body = init.body;
        if (isBlob(body)) {
          body = await body.arrayBuffer();
        }
        host.request({
          url,
          method: init.method ?? 'GET',
          header: init.headers ?? {},
          data: body,
          timeout: 60_000,
          success(result) {
            resolve(responseFrom(url, result));
          },
          fail(error) {
            reject(new Error(error.errMsg ?? 'wx.request failed'));
          },
        });
      })();
    });
  };
}
