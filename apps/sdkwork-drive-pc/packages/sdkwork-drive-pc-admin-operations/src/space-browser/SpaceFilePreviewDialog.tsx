import { useEffect, useMemo } from 'react';
import { buildFilePreviewLabels, useTranslation } from 'sdkwork-drive-pc-commons';
import {
  FilePreviewSurface,
  useFilePreviewLabels,
  type FilePreviewLabelsInput,
  type FilePreviewResource,
} from 'sdkwork-drive-pc-file-preview';
import type { SpaceBrowserNode } from './types';

export interface SpaceFilePreviewDialogProps {
  labels?: FilePreviewLabelsInput;
  node: SpaceBrowserNode;
  onClose: () => void;
  resource: FilePreviewResource;
}

/**
 * 空间文件预览对话框。
 *
 * 只做三件事：铺满视口的遮罩、Esc/点遮罩关闭、把内容通道交给
 * `FilePreviewSurface`。预览本身（种类判定、Markdown/HTML/Office 渲染、VS Code
 * 编辑器、加载与失败状态）全部来自共享预览包，空间浏览器因此不必再养一套格式分支。
 */
export function SpaceFilePreviewDialog({
  labels,
  node,
  onClose,
  resource,
}: SpaceFilePreviewDialogProps) {
  const { t } = useTranslation();
  // 预览工具条的文案来自 drive 共享字典；宿主仍可用 `labels` 覆盖个别字段。
  const dictionaryLabels = useMemo(() => buildFilePreviewLabels(t), [t]);
  const labelsInput = useMemo(
    () => (labels ? { ...dictionaryLabels, ...labels } : dictionaryLabels),
    [dictionaryLabels, labels],
  );
  const mergedLabels = useFilePreviewLabels(labelsInput);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-neutral-950/80 p-2 backdrop-blur-sm sm:p-6"
      data-space-preview-open="true"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="presentation"
    >
      <div
        aria-label={`${mergedLabels.preview}: ${node.nodeName}`}
        aria-modal="true"
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-neutral-800 bg-white shadow-2xl dark:bg-neutral-950"
        role="dialog"
      >
        <FilePreviewSurface
          className="h-full"
          labels={mergedLabels}
          onClose={onClose}
          resource={resource}
        />
      </div>
    </div>
  );
}
