/* @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HtmlFilePreview } from '../../src/components/previews/HtmlFilePreview';
import { MarkdownFilePreview } from '../../src/components/previews/MarkdownFilePreview';
import { DEFAULT_FILE_PREVIEW_LABELS as labels } from '../../src/i18n/filePreviewLabels';

afterEach(cleanup);

describe('MarkdownFilePreview', () => {
  const markdown = [
    '# Release notes',
    '',
    'A paragraph with **bold** and `inline code`.',
    '',
    '| Item | Amount |',
    '| --- | --- |',
    '| Hosting | 1200 |',
    '',
    '- [x] shipped',
    '',
    '```ts',
    'const answer = 42;',
    '```',
    '',
    '[click me](javascript:alert(1))',
  ].join('\n');

  it('renders CommonMark headings, GFM tables, task lists and highlighted code fences', () => {
    const { container } = render(
      <MarkdownFilePreview labels={labels} name="notes.md" text={markdown} />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Release notes' })).toBeDefined();
    expect(screen.getByRole('table')).toBeDefined();
    expect(screen.getByRole('columnheader', { name: 'Amount' })).toBeDefined();
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText('bold').tagName).toBe('STRONG');

    // 代码块由 rehype-highlight 按语言着色：ts 片段里的关键字必须拿到 hljs 类。
    const codeBlock = container.querySelector('pre code');
    expect(codeBlock).not.toBeNull();
    expect(codeBlock?.className).toContain('hljs');
    expect(codeBlock?.textContent).toContain('const answer = 42;');
  });

  it('keeps executable URLs and raw HTML inert', () => {
    const { container } = render(
      <MarkdownFilePreview
        labels={labels}
        name="unsafe.md"
        text={'<script>globalThis.__markdownPwned = true</script>\n\n[run](javascript:alert(1))'}
      />,
    );

    // 原始 HTML 被转义成文本，不会变成可执行节点。
    expect(container.querySelector('script')).toBeNull();
    expect((globalThis as { __markdownPwned?: boolean }).__markdownPwned).toBeUndefined();
    expect(container.textContent).toContain('<script>');

    // javascript: 链接被 URL 白名单清空，而不是原样交给 href。
    const link = screen.getByText('run');
    expect(link.getAttribute('href') ?? '').not.toContain('javascript:');
  });

  it('switches to a source view that shows the original markdown', () => {
    render(<MarkdownFilePreview labels={labels} name="notes.md" text={markdown} />);

    fireEvent.click(screen.getByRole('button', { name: labels.source }));

    expect(screen.queryByRole('heading', { level: 1, name: 'Release notes' })).toBeNull();
    expect(screen.getByText((content) => content.includes('| Item | Amount |'))).toBeDefined();
  });
});

describe('HtmlFilePreview', () => {
  const html = '<!doctype html><html><body><h1>Landing page</h1></body></html>';

  it('renders the document in a fully sandboxed iframe', () => {
    const { container } = render(
      <HtmlFilePreview labels={labels} name="index.html" text={html} />,
    );

    const frame = container.querySelector('iframe');
    expect(frame).not.toBeNull();
    // 空 sandbox 即「不给脚本、不给同源、不给弹窗/跳转」。
    expect(frame?.getAttribute('sandbox')).toBe('');
    expect(frame?.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(frame?.getAttribute('srcdoc')).toBe(html);
  });

  it('shows the markup in the source view', () => {
    render(<HtmlFilePreview labels={labels} name="index.html" text={html} />);

    fireEvent.click(screen.getByRole('button', { name: labels.source }));

    expect(screen.queryByRole('heading', { level: 1, name: 'Landing page' })).toBeNull();
    expect(screen.getByText((content) => content.includes('<h1>Landing page</h1>'))).toBeDefined();
  });
});
