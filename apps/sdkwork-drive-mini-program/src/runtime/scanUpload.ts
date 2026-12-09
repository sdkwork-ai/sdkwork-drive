/**
 * Scan-upload session for the Drive WeChat mini program.
 *
 * The desktop editor renders the scan-upload landing URL as a QR code. WeChat
 * opens this mini program (普通链接二维码 rule or URL Link), the page extracts
 * `spaceId` / folder / share token from the URL, signs the visitor in silently
 * through `wx.login` -> IAM mini-program session, and uploads the picked image
 * into the session folder with the share token. The desktop polls that folder.
 */

import { DefaultAuthTokenManager, type AuthTokenManager } from '@sdkwork/sdk-common';
import { createClient as createIamClient } from '@sdkwork/iam-app-sdk';
import { createClient as createDriveClient, type SdkworkDriveAppClient } from '@sdkwork/drive-app-sdk';

import { installMiniBlob, installMiniFetch } from './polyfills';
import {
  DRIVE_MP_API_BASE_URL,
  DRIVE_MP_IAM_API_BASE_URL,
  DRIVE_MP_SCAN_UPLOAD_APP_RESOURCE_TYPE,
  DRIVE_MP_SCAN_UPLOAD_SCENE,
  DRIVE_MP_SCAN_UPLOAD_SOURCE,
} from './config';
import { resolveWx, type WxHost } from './wx';

export interface ScanUploadTarget {
  spaceId: string;
  folderId: string;
  token: string;
  purpose: string;
}

export interface ScanUploadResult {
  nodeId?: string;
  uploadItemId: string;
}

interface Runtime {
  host: WxHost;
  tokenManager: AuthTokenManager;
  iam: ReturnType<typeof createIamClient>;
  drive: SdkworkDriveAppClient;
  signedIn: boolean;
}

let runtime: Runtime | null = null;
let maxImageBytesCache: number | null = null;

/** Fallback bound when the deployment cannot be read; the server enforces it too. */
const FALLBACK_MAX_IMAGE_BYTES = 20 * 1024 * 1024;

/**
 * Resolve the deployment's scan image bound once per launch.
 * @param current - initialized runtime.
 * @returns the maximum accepted image size in bytes.
 */
async function resolveMaxImageBytes(current: Runtime): Promise<number> {
  if (maxImageBytesCache !== null) {
    return maxImageBytesCache;
  }
  try {
    const config = await current.drive.drive.scanUpload.config.retrieve();
    const bytes = Number(config.maxImageBytes);
    maxImageBytesCache = Number.isFinite(bytes) && bytes > 0 ? bytes : FALLBACK_MAX_IMAGE_BYTES;
  } catch {
    maxImageBytesCache = FALLBACK_MAX_IMAGE_BYTES;
  }
  return maxImageBytesCache;
}

/** Install the platform polyfills and build the SDK clients once per launch. */
export function configureScanUploadRuntime(): Runtime {
  if (runtime !== null) {
    return runtime;
  }
  const host = resolveWx();
  installMiniBlob();
  installMiniFetch(host);
  const tokenManager = new DefaultAuthTokenManager();
  const iam = createIamClient({
    baseUrl: DRIVE_MP_IAM_API_BASE_URL,
    authMode: 'dual-token',
    tokenManager,
  });
  const drive = createDriveClient({
    baseUrl: DRIVE_MP_API_BASE_URL,
    authMode: 'dual-token',
    tokenManager,
  });
  runtime = { host, tokenManager, iam, drive, signedIn: false };
  return runtime;
}

/** Whether the build injected a usable API origin. */
export function isRuntimeConfigured(): boolean {
  return DRIVE_MP_API_BASE_URL.trim() !== '';
}

/**
 * Exchange the one-time `wx.login` code for an IAM dual-token session.
 * The code is never logged or persisted.
 */
export async function signInWithWechat(): Promise<boolean> {
  const current = runtime;
  if (current === null) {
    return false;
  }
  if (current.signedIn) {
    return true;
  }
  const code = await new Promise<string>((resolve, reject) => {
    current.host.login({
      success(result) {
        const value = typeof result.code === 'string' ? result.code.trim() : '';
        if (value === '') {
          reject(new Error('wx.login 未返回 code'));
          return;
        }
        resolve(value);
      },
      fail(error) {
        reject(new Error(error.errMsg ?? 'wx.login 失败'));
      },
    });
  });
  const payload = await current.iam.oauth.miniProgramSessions.create({
    jsCode: code,
    providerCode: 'wechat_mini_program',
  });
  const session = extractSession(payload);
  current.tokenManager.setTokens({
    accessToken: session.accessToken,
    authToken: session.authToken,
  });
  current.signedIn = true;
  return true;
}

/**
 * Upload one image into the scan session folder.
 * @param target - space, folder and share token from the landing URL.
 * @param file - chosen media file.
 * @param onProgress - upload progress percentage callback.
 */
export async function uploadScanImage(
  target: ScanUploadTarget,
  file: { path: string; size: number; contentType: string; name: string },
  onProgress?: (percent: number) => void,
): Promise<ScanUploadResult> {
  const current = runtime;
  if (current === null) {
    throw new Error('扫码上传运行时未初始化');
  }
  if (!current.signedIn) {
    await signInWithWechat();
  }
  if (!file.contentType.toLowerCase().startsWith('image/')) {
    throw new Error('只能上传图片文件');
  }
  const maxImageBytes = await resolveMaxImageBytes(current);
  if (file.size > maxImageBytes) {
    throw new Error(`图片不能超过 ${Math.floor(maxImageBytes / (1024 * 1024))}MB`);
  }
  const readRange = (offsetBytes: number, lengthBytes: number): Promise<ArrayBuffer> =>
    new Promise((resolve, reject) => {
      current.host.getFileSystemManager().readFile({
        filePath: file.path,
        position: offsetBytes,
        length: lengthBytes,
        success(result) {
          if (result.data instanceof ArrayBuffer) {
            resolve(result.data);
            return;
          }
          reject(new Error('读取本地图片失败'));
        },
        fail(error) {
          reject(new Error(error.errMsg ?? '读取本地图片失败'));
        },
      });
    });
  try {
    // Claim the writer share link first so completing the upload passes the
    // node ACL even when the scanner is not the folder owner.
    await current.drive.drive.shareLinks.claim(target.token);
  } catch {
    // The owner's own claim may report "already claimed"; the upload itself is
    // authorized by the app API below.
  }
  const result = await current.drive.uploader.uploadImage({
    spaceId: target.spaceId,
    parentNodeId: target.folderId,
    shareToken: target.token,
    appResourceType: DRIVE_MP_SCAN_UPLOAD_APP_RESOURCE_TYPE,
    appResourceId: target.folderId,
    scene: DRIVE_MP_SCAN_UPLOAD_SCENE,
    source: DRIVE_MP_SCAN_UPLOAD_SOURCE,
    file: { size: file.size, type: file.contentType, name: file.name, readRange },
    ...(onProgress === undefined
      ? {}
      : {
          onProgress: (progress) => {
            const total = progress.totalBytes;
            onProgress(total > 0 ? Math.round((progress.uploadedBytes / total) * 100) : 0);
          },
        }),
  });
  return {
    ...(result.uploadItem.nodeId === undefined ? {} : { nodeId: result.uploadItem.nodeId }),
    uploadItemId: result.uploadItem.id,
  };
}

interface ExtractedSession {
  accessToken: string;
  authToken: string;
}

/**
 * Read the dual-token pair out of the IAM exchange response.
 *
 * The generated operation returns the item payload; the extractor also accepts
 * nested `item`/`session`/`data` wrappers so an envelope change cannot break the
 * page silently.
 */
function extractSession(value: unknown): ExtractedSession {
  const seen: Array<Record<string, unknown>> = [];
  const visit = (node: unknown): void => {
    if (node === null || typeof node !== 'object' || Array.isArray(node)) {
      return;
    }
    const record = node as Record<string, unknown>;
    seen.push(record);
    for (const key of ['item', 'session', 'data']) {
      visit(record[key]);
    }
  };
  visit(value);
  for (const record of seen) {
    const accessToken = readToken(record.accessToken) ?? readToken(record.access_token);
    const authToken = readToken(record.authToken) ?? readToken(record.auth_token);
    if (accessToken !== null && authToken !== null) {
      return { accessToken, authToken };
    }
  }
  throw new Error('微信登录未返回有效的会话凭证');
}

function readToken(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}
