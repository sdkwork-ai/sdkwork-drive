/**
 * Minimal WeChat mini-program host surface used by the scan-upload page.
 *
 * The page only needs request/login/media/filesystem/toast, so this stays a
 * structural subset instead of pulling the whole mini-program typings catalogue
 * into the workspace.
 */

export interface WxRequestResult {
  statusCode: number;
  header: Record<string, string>;
  data: unknown;
}

export interface WxRequestTask {
  abort(): void;
}

export interface WxRequestOptions {
  url: string;
  method?: string;
  header?: Record<string, string>;
  data?: unknown;
  timeout?: number;
  responseType?: 'text' | 'arraybuffer';
  success?(result: WxRequestResult): void;
  fail?(error: { errMsg?: string }): void;
}

export interface WxChooseMediaResult {
  tempFiles: Array<{ tempFilePath: string; size: number; fileType?: string }>;
}

export interface WxHost {
  request(options: WxRequestOptions): WxRequestTask;
  login(options: {
    success(result: { code?: string }): void;
    fail(error: { errMsg?: string }): void;
  }): void;
  chooseMedia(options: {
    count: number;
    mediaType: Array<'image' | 'video'>;
    sourceType: Array<'album' | 'camera'>;
    success(result: WxChooseMediaResult): void;
    fail(error: { errMsg?: string }): void;
  }): void;
  getFileSystemManager(): {
    readFile(options: {
      filePath: string;
      position?: number;
      length?: number;
      success(result: { data: ArrayBuffer | string }): void;
      fail(error: { errMsg?: string }): void;
    }): void;
  };
  showToast(options: { title: string; icon?: 'none' | 'success' | 'error' }): void;
  setClipboardData?(options: { data: string }): void;
}

/** Resolve the mini-program host object. */
export function resolveWx(): WxHost {
  const host = (globalThis as { wx?: WxHost }).wx;
  if (host === undefined) {
    throw new Error('WeChat mini-program host (wx) is unavailable');
  }
  return host;
}
