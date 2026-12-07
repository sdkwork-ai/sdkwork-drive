import { useState } from 'react';
import { Check, Copy, RotateCw } from 'lucide-react';
import type { FilePreviewLabels } from '../../i18n/filePreviewLabels';
import {
  PREVIEW_GHOST_BUTTON_CLASS,
  PREVIEW_ICON_BUTTON_CLASS,
  PREVIEW_MONO_CLASS,
  PREVIEW_SCROLL_CLASS,
} from '../previewStyles';
import { PreviewViewModeSwitch, type PreviewViewMode } from './PreviewViewModeSwitch';

export interface HtmlFilePreviewProps {
  labels: FilePreviewLabels;
  name: string;
  text: string;
}

/**
 * HTML 预览：沙箱 iframe 渲染 + 源码视图。
 *
 * 安全边界是 `sandbox` 空属性：不给 `allow-scripts`，文件里的脚本不会执行；不给
 * `allow-same-origin`，文档处于不透明源，读不到宿主的 DOM、Cookie 与存储；不给
 * `allow-top-navigation` / `allow-popups`，页面里的跳转与弹窗都失效。因此可以安全地
 * 把任意上传的 `.html` 渲染出来，而不是只能看源码。
 *
 * 之所以用 `srcDoc` 而不是 blob URL：blob URL 的源与宿主同源，一旦误加
 * `allow-same-origin` 就等于把宿主的存储交给文件内容；`srcDoc` 永远是不透明源。
 */
export function HtmlFilePreview({ labels, name, text }: HtmlFilePreviewProps) {
  const [mode, setMode] = useState<PreviewViewMode>('rendered');
  const [copied, setCopied] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const copyAll = () => {
    void navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      },
      () => undefined,
    );
  };

  return (
    <div className="flex h-full w-full flex-col bg-white dark:bg-neutral-950">
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-neutral-200 bg-white/90 px-3 py-1.5 dark:border-neutral-800 dark:bg-neutral-900/90">
        <PreviewViewModeSwitch labels={labels} mode={mode} onChange={setMode} />
        <span className="min-w-0 flex-1 truncate text-[11px] text-neutral-500 dark:text-neutral-400" title={name}>
          {name}
        </span>
        {mode === 'rendered' ? (
          <button
            type="button"
            className={PREVIEW_ICON_BUTTON_CLASS}
            title={labels.retry}
            aria-label={labels.retry}
            onClick={() => setReloadKey((value) => value + 1)}
          >
            <RotateCw aria-hidden="true" size={13} />
          </button>
        ) : null}
        <button
          type="button"
          className={PREVIEW_GHOST_BUTTON_CLASS}
          title={copied ? labels.copied : labels.copy}
          aria-label={copied ? labels.copied : labels.copy}
          onClick={copyAll}
        >
          {copied ? <Check aria-hidden="true" size={13} /> : <Copy aria-hidden="true" size={13} />}
        </button>
      </div>

      {mode === 'rendered' ? (
        <iframe
          key={reloadKey}
          className="min-h-0 w-full flex-1 border-0 bg-white"
          referrerPolicy="no-referrer"
          sandbox=""
          srcDoc={text}
          title={`${labels.preview}: ${name}`}
        />
      ) : (
        <div className={PREVIEW_SCROLL_CLASS}>
          <pre className={`${PREVIEW_MONO_CLASS} whitespace-pre-wrap break-words px-4 py-3`}>{text}</pre>
        </div>
      )}
    </div>
  );
}
