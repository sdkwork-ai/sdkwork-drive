import type { DriveFile, DriveFileService } from 'sdkwork-drive-pc-core';
import {
  DEFAULT_INLINE_PREVIEW_LIMIT_BYTES,
  type FilePreviewResource,
} from 'sdkwork-drive-pc-file-preview';
import type { SpaceBrowserNode, SpaceBrowserPreviewPort } from './types';

/**
 * int64 体积字段 -> 展示用 number。
 *
 * `contentLength` 在 wire 上是十进制字符串（int64 约定）。只有落在安全整数范围内才
 * 转成 number 用于「是否超过内联上限」的判断；超出范围说明文件大得根本不可能内联
 * 预览，直接给 `undefined` 交给读取通道拒绝，而不是先截断成一个错误的小体积。
 */
function safePreviewSizeBytes(contentLength: string): number | undefined {
  if (!/^\d+$/.test(contentLength)) {
    return undefined;
  }
  const value = Number(contentLength);
  return Number.isSafeInteger(value) ? value : undefined;
}

/** 把管理平面的节点投影成 `DriveFileService` 能读的节点形状。 */
export function spaceNodeToPreviewFile(node: SpaceBrowserNode): DriveFile {
  return {
    id: node.id,
    name: node.nodeName,
    type: 'file',
    spaceId: node.spaceId,
    mimeType: node.contentType ?? undefined,
    size: safePreviewSizeBytes(node.contentLength),
    updatedAt: node.updatedAt,
    ownerId: node.ownerSubjectId,
  };
}

/**
 * 用用户态 `DriveFileService` 实现空间预览通道。
 *
 * 管理端拿到的只有节点元数据；真正读内容走的是调用者自己的 App SDK 凭据（下载授权 +
 * 节点内容接口），因此权限仍然由服务端裁决：算子没有读权限的节点会在预览面板里看到
 * 403 的原文，而不是被前端悄悄放行。写回通道不提供——管理平面是只读的。
 */
export function createSpaceNodePreviewPort({
  fileService,
}: {
  fileService: DriveFileService;
}): SpaceBrowserPreviewPort {
  return {
    createResource(node) {
      if (node.nodeType !== 'file') {
        return null;
      }
      const file = spaceNodeToPreviewFile(node);
      const resource: FilePreviewResource = {
        name: file.name,
        contentType: file.mimeType,
        sizeBytes: file.size,
        inlineLimitBytes: DEFAULT_INLINE_PREVIEW_LIMIT_BYTES,
        readText: async (options) => {
          const content = await fileService.readFileText(file, { signal: options?.signal });
          return content.content;
        },
        readBytes: async (options) => {
          const content = await fileService.readFileBytes(file, { signal: options?.signal });
          return content.bytes;
        },
      };
      return resource;
    },
  };
}
