import { Code2, Eye } from 'lucide-react';
import type { FilePreviewLabels } from '../../i18n/filePreviewLabels';
import { PREVIEW_GHOST_BUTTON_CLASS } from '../previewStyles';

export type PreviewViewMode = 'rendered' | 'source';

export interface PreviewViewModeSwitchProps {
  labels: FilePreviewLabels;
  mode: PreviewViewMode;
  onChange: (mode: PreviewViewMode) => void;
}

/**
 * 「渲染 / 源码」切换。
 *
 * Markdown 与 HTML 预览都有这两个视图，切换器抽成一份：两处各写一遍按钮状态，
 * 迟早会出现一边高亮错了、另一边按不动。`aria-pressed` 让读屏知道当前是哪个视图。
 */
export function PreviewViewModeSwitch({ labels, mode, onChange }: PreviewViewModeSwitchProps) {
  return (
    <div className="flex shrink-0 items-center gap-0.5 rounded-md border border-neutral-200 p-0.5 dark:border-neutral-700">
      <button
        type="button"
        aria-pressed={mode === 'rendered'}
        className={`${PREVIEW_GHOST_BUTTON_CLASS}${mode === 'rendered' ? ' bg-neutral-100 dark:bg-neutral-800' : ''}`}
        onClick={() => onChange('rendered')}
        title={labels.rendered}
      >
        <Eye aria-hidden="true" size={13} />
        {labels.rendered}
      </button>
      <button
        type="button"
        aria-pressed={mode === 'source'}
        className={`${PREVIEW_GHOST_BUTTON_CLASS}${mode === 'source' ? ' bg-neutral-100 dark:bg-neutral-800' : ''}`}
        onClick={() => onChange('source')}
        title={labels.source}
      >
        <Code2 aria-hidden="true" size={13} />
        {labels.source}
      </button>
    </div>
  );
}
