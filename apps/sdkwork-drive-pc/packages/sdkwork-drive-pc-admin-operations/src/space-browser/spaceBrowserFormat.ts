import type { SpaceBrowserCategory, SpaceBrowserNode } from './types';

type Translate = (key: string, params?: Record<string, string | number>) => string;

const CONTENT_TYPE_GROUPS: ReadonlySet<string> = new Set([
  'image',
  'video',
  'audio',
  'text',
  'document',
  'archive',
  'binary',
]);

/**
 * Human-readable size for display only.
 *
 * The wire value stays a string everywhere else; the numeric conversion here is
 * confined to formatting and never feeds a comparison or a request.
 */
export function formatSpaceBrowserBytes(value: string | undefined): string {
  if (!value) {
    return '—';
  }
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '—';
  }
  if (bytes === 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let amount = bytes;
  let unit = 0;
  while (amount >= 1024 && unit < units.length - 1) {
    amount /= 1024;
    unit += 1;
  }
  const digits = unit === 0 ? 0 : amount >= 100 ? 0 : amount >= 10 ? 1 : 2;
  return `${amount.toFixed(digits)} ${units[unit]}`;
}

export function formatSpaceBrowserInstant(
  value: string | undefined,
  language: string,
): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  try {
    return new Intl.DateTimeFormat(language, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

/** Sidebar / icon category for a node. */
export function resolveSpaceBrowserCategory(node: SpaceBrowserNode): SpaceBrowserCategory {
  if (node.nodeType === 'folder') {
    return 'folder';
  }
  if (node.nodeType === 'shortcut' || node.nodeType === 'virtual_reference') {
    return 'binary';
  }
  const group = node.contentTypeGroup ?? '';
  return CONTENT_TYPE_GROUPS.has(group) ? (group as SpaceBrowserCategory) : 'binary';
}

/**
 * Type column label: extension for files, localized node type otherwise.
 *
 * The generated vocabulary (`nodeType` / `contentTypeGroup`) lives in the drive
 * commons dictionary, so the browser does not carry a second copy of it.
 */
export function resolveSpaceBrowserTypeLabel(node: SpaceBrowserNode, t: Translate): string {
  if (node.nodeType === 'folder') {
    return t('spaceBrowser.folderType');
  }
  if (node.nodeType === 'shortcut') {
    return t('nodeType.shortcut');
  }
  if (node.nodeType === 'virtual_reference') {
    return t('nodeType.virtual_reference');
  }
  const extension = node.fileExtension?.trim();
  if (extension) {
    return extension.toUpperCase();
  }
  const group = node.contentTypeGroup ?? '';
  if (CONTENT_TYPE_GROUPS.has(group)) {
    return t(`contentTypeGroup.${group}`);
  }
  return t('nodeType.file');
}
