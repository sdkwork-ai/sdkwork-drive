import type { DriveFile, DriveFileService } from 'sdkwork-drive-pc-core';
import type { FilePreviewResource } from 'sdkwork-drive-pc-file-preview';

/**
 * Drive 控制台的预览内联上限。
 *
 * 与 `DriveFileService.readFileText` 的内存保护阈值一致：超过它的文件不下载到浏览器，
 * 预览层直接给出「文件过大」面板与下载入口，而不是先读几十兆再失败。
 */
export const DRIVE_INLINE_PREVIEW_LIMIT_BYTES = 10 * 1024 * 1024;

export interface CreateDriveFilePreviewResourceOptions {
  file: DriveFile;
  fileService: DriveFileService;
  /** 回收站等只读视图：不提供写回通道，预览自动变成只读。 */
  readOnly?: boolean;
  /** 下载入口（宿主已有下载队列，预览层只负责触发）。 */
  download?: () => void | Promise<void>;
}

/**
 * 把「Drive 节点 + DriveFileService」折成预览组件的内容端口。
 *
 * 预览包不认识 drive SDK、节点 id 或下载授权：它只要求「读文本 / 读字节 / 写回 /
 * 下载」四个能力。适配器负责在两者之间翻译，于是同一批预览组件既能挂在 Drive 控制台
 * 的预签名直链上，也能挂在存储桶内容接口上，而预览层一行都不用改。
 */
export function createDriveFilePreviewResource({
  file,
  fileService,
  readOnly = false,
  download,
}: CreateDriveFilePreviewResourceOptions): FilePreviewResource {
  return {
    name: file.name,
    contentType: file.mimeType,
    sizeBytes: file.size,
    inlineLimitBytes: DRIVE_INLINE_PREVIEW_LIMIT_BYTES,
    readText: async (options) => {
      const content = await fileService.readFileText(file, { signal: options?.signal });
      return content.content;
    },
    readBytes: async (options) => {
      const content = await fileService.readFileBytes(file, { signal: options?.signal });
      return content.bytes;
    },
    // 只读视图没有写通道：`FilePreviewSurface` 因此不会渲染「编辑」，草稿守卫也不会
    // 假装存在一个可以保存的出口。
    saveText: readOnly
      ? undefined
      : (text, options) => fileService.saveFileText(file, text, file.mimeType, {
          signal: options?.signal,
        }),
    download,
  };
}
