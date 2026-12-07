import { useMemo, useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy } from 'lucide-react';
import type { FilePreviewLabels } from '../../i18n/filePreviewLabels';
import {
  PREVIEW_GHOST_BUTTON_CLASS,
  PREVIEW_MONO_CLASS,
  PREVIEW_SCROLL_CLASS,
} from '../previewStyles';
import { PreviewViewModeSwitch, type PreviewViewMode } from './PreviewViewModeSwitch';
import './markdownPreviewStyles.css';

export interface MarkdownFilePreviewProps {
  labels: FilePreviewLabels;
  name: string;
  text: string;
}

const REMARK_PLUGINS = [remarkGfm];
const REHYPE_PLUGINS = [rehypeHighlight];

/**
 * Markdown 里的 URL 白名单。
 *
 * `react-markdown` 默认的转换会丢掉 `data:image/*`，而 Markdown 文档里内联的截图
 * 与图标经常就是 base64；同时它也会把 `javascript:` 这类可执行协议放给 `href`，
 * 所以两边都显式声明：图片允许 data/http/https/blob，链接只允许可安全导航的协议。
 */
function markdownUrlTransform(url: string, key: string): string {
  const trimmed = url.trim();
  if (trimmed === '') {
    return '';
  }
  if (key === 'src') {
    if (/^data:image\/(?:png|jpe?g|gif|webp|avif|bmp|x-icon|svg\+xml);base64,/i.test(trimmed)) {
      return trimmed;
    }
    if (/^(?:https?|blob):/i.test(trimmed)) {
      return trimmed;
    }
    return '';
  }
  // 相对路径在预览里没有基准目录，只会解析到宿主自己的路由；只放行绝对协议与页内锚点。
  if (/^(?:https?|mailto|tel):/i.test(trimmed) || trimmed.startsWith('#')) {
    return trimmed;
  }
  return '';
}

/** 外链统一新窗口打开：预览面板里跳走会把宿主当前的文件列表一起丢掉。 */
const MARKDOWN_COMPONENTS: Components = {
  a({ children, href, node: _node, ...rest }) {
    const external = typeof href === 'string' && /^https?:/i.test(href);
    return (
      <a
        {...rest}
        href={href}
        rel={external ? 'noreferrer noopener' : undefined}
        target={external ? '_blank' : undefined}
      >
        {children}
      </a>
    );
  },
  img({ node: _node, ...rest }) {
    return <img {...rest} alt={rest.alt ?? ''} loading="lazy" />;
  },
};

/**
 * Markdown 预览：GFM 渲染（表格、任务列表、删除线、自动链接）与源码视图。
 *
 * 渲染引擎是 `react-markdown` + `remark-gfm` + `rehype-highlight`：与 VS Code 的
 * Markdown 预览同一套语义（CommonMark + GFM），代码块按语言高亮。安全边界由
 * `react-markdown` 保证——原始 HTML 被转义而不是执行，URL 再经上面的白名单收口，
 * 所以 `README.md` 里写 `<script>` 不会在宿主页面里跑起来。
 */
export function MarkdownFilePreview({ labels, name, text }: MarkdownFilePreviewProps) {
  const [view, setView] = useState<PreviewViewMode>('rendered');
  const [copied, setCopied] = useState(false);
  const markdown = useMemo(
    () => (
      <ReactMarkdown
        components={MARKDOWN_COMPONENTS}
        rehypePlugins={REHYPE_PLUGINS}
        remarkPlugins={REMARK_PLUGINS}
        urlTransform={markdownUrlTransform}
      >
        {text}
      </ReactMarkdown>
    ),
    [text],
  );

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
        <PreviewViewModeSwitch labels={labels} mode={view} onChange={setView} />
        <span className="min-w-0 flex-1 truncate text-[11px] text-neutral-500 dark:text-neutral-400" title={name}>
          {name}
        </span>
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

      {view === 'rendered' ? (
        <div className={PREVIEW_SCROLL_CLASS}>
          <article className="fpp-markdown mx-auto max-w-none px-5 py-6 sm:px-8">{markdown}</article>
        </div>
      ) : (
        <div className={PREVIEW_SCROLL_CLASS}>
          <pre className={`${PREVIEW_MONO_CLASS} whitespace-pre-wrap break-words px-4 py-3`}>{text}</pre>
        </div>
      )}
    </div>
  );
}
