import type { SpaceBrowserNode } from './types';

export type Translate = (key: string, params?: Record<string, string | number>) => string;

/**
 * Space file filter model.
 *
 * Mirrors `sdkwork-drive-pc-file/src/components/fileBrowserFilter.ts` (same type
 * buckets, date presets, and source scope) but is expressed over the admin node
 * projection. Keeping the model identical means an operator sees "PDF",
 * "Spreadsheet", "Last 7 days" and "来源" exactly as in the drive workspace.
 */

export type SpaceFileTypeKind =
  | 'folder'
  | 'document'
  | 'spreadsheet'
  | 'presentation'
  | 'pdf'
  | 'image'
  | 'video'
  | 'audio'
  | 'archive'
  | 'text'
  | 'code'
  | 'other';

export type SpaceFileModifiedRange =
  | 'any'
  | 'today'
  | 'last7days'
  | 'last30days'
  | 'thisYear'
  | 'lastYear'
  | 'custom';

/** Source scope: any file in the space, or files created by the operator. */
export type SpaceFileOwnerScope = 'any' | 'mine';

export interface SpaceFileFilter {
  /** Single-select type bucket; empty means every type. */
  types: SpaceFileTypeKind[];
  modified: SpaceFileModifiedRange;
  modifiedFrom?: string;
  modifiedTo?: string;
  owner: SpaceFileOwnerScope;
}

export interface SpaceFileFilterContext {
  now?: Date;
  currentUserId?: string;
}

export interface SpaceFileFilterTypeOption {
  kind: SpaceFileTypeKind;
  labelKey: string;
}

export const SPACE_FILE_FILTER_TYPE_OPTIONS: ReadonlyArray<SpaceFileFilterTypeOption> = [
  { kind: 'folder', labelKey: 'fileTypeFolder' },
  { kind: 'document', labelKey: 'fileTypeDocument' },
  { kind: 'spreadsheet', labelKey: 'fileTypeSpreadsheet' },
  { kind: 'presentation', labelKey: 'fileTypePresentation' },
  { kind: 'image', labelKey: 'fileTypeImage' },
  { kind: 'video', labelKey: 'fileTypeVideo' },
  { kind: 'text', labelKey: 'fileTypeText' },
  { kind: 'code', labelKey: 'fileTypeCode' },
  { kind: 'pdf', labelKey: 'fileTypePdf' },
  { kind: 'archive', labelKey: 'fileTypeArchive' },
  { kind: 'audio', labelKey: 'fileTypeAudio' },
  { kind: 'other', labelKey: 'fileTypeOther' },
];

export const DEFAULT_SPACE_FILE_FILTER: SpaceFileFilter = {
  types: [],
  modified: 'any',
  owner: 'any',
};

export function resolveSpaceFileTypeLabel(
  kind: SpaceFileTypeKind,
  tf: Translate,
): string {
  const option = SPACE_FILE_FILTER_TYPE_OPTIONS.find((candidate) => candidate.kind === kind);
  return option ? tf(option.labelKey) : kind;
}

export function resolveSpaceFileModifiedLabel(
  filter: Pick<SpaceFileFilter, 'modified' | 'modifiedFrom' | 'modifiedTo'>,
  tf: Translate,
  now: Date = new Date(),
): string | undefined {
  const currentYear = now.getFullYear();
  switch (filter.modified) {
    case 'today':
      return tf('filters.today');
    case 'last7days':
      return tf('filters.last7days');
    case 'last30days':
      return tf('filters.last30days');
    case 'thisYear':
      return tf('filters.thisYear', { year: currentYear });
    case 'lastYear':
      return tf('filters.lastYear', { year: currentYear - 1 });
    case 'custom': {
      if (!filter.modifiedFrom && !filter.modifiedTo) {
        return undefined;
      }
      if (filter.modifiedFrom && filter.modifiedTo) {
        return `${filter.modifiedFrom} – ${filter.modifiedTo}`;
      }
      return filter.modifiedFrom
        ? tf('filters.customFrom', { date: filter.modifiedFrom })
        : tf('filters.customTo', { date: filter.modifiedTo ?? '' });
    }
    case 'any':
    default:
      return undefined;
  }
}

const EXTENSION_TYPE_MAP: Readonly<Record<string, SpaceFileTypeKind>> = {
  doc: 'document',
  docx: 'document',
  docm: 'document',
  dot: 'document',
  dotx: 'document',
  odt: 'document',
  ott: 'document',
  pages: 'document',
  rtf: 'document',
  wps: 'document',
  xls: 'spreadsheet',
  xlsx: 'spreadsheet',
  xlsm: 'spreadsheet',
  xlsb: 'spreadsheet',
  ods: 'spreadsheet',
  ots: 'spreadsheet',
  numbers: 'spreadsheet',
  csv: 'spreadsheet',
  tsv: 'spreadsheet',
  ppt: 'presentation',
  pptx: 'presentation',
  pptm: 'presentation',
  odp: 'presentation',
  otp: 'presentation',
  key: 'presentation',
  pdf: 'pdf',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  jfif: 'image',
  gif: 'image',
  webp: 'image',
  svg: 'image',
  heic: 'image',
  heif: 'image',
  avif: 'image',
  bmp: 'image',
  tif: 'image',
  tiff: 'image',
  ico: 'image',
  mp4: 'video',
  m4v: 'video',
  mov: 'video',
  webm: 'video',
  mkv: 'video',
  avi: 'video',
  wmv: 'video',
  flv: 'video',
  mpg: 'video',
  mpeg: 'video',
  ogv: 'video',
  mp3: 'audio',
  wav: 'audio',
  flac: 'audio',
  aac: 'audio',
  ogg: 'audio',
  oga: 'audio',
  m4a: 'audio',
  wma: 'audio',
  opus: 'audio',
  zip: 'archive',
  rar: 'archive',
  '7z': 'archive',
  tar: 'archive',
  gz: 'archive',
  tgz: 'archive',
  bz2: 'archive',
  xz: 'archive',
  zst: 'archive',
  txt: 'text',
  text: 'text',
  md: 'text',
  markdown: 'text',
  mdx: 'text',
  rst: 'text',
  log: 'text',
  tex: 'text',
  js: 'code',
  jsx: 'code',
  ts: 'code',
  tsx: 'code',
  mjs: 'code',
  cjs: 'code',
  json: 'code',
  jsonc: 'code',
  yaml: 'code',
  yml: 'code',
  toml: 'code',
  ini: 'code',
  conf: 'code',
  html: 'code',
  htm: 'code',
  xhtml: 'code',
  css: 'code',
  scss: 'code',
  sass: 'code',
  less: 'code',
  xml: 'code',
  sql: 'code',
  sh: 'code',
  bash: 'code',
  ps1: 'code',
  bat: 'code',
  py: 'code',
  rs: 'code',
  go: 'code',
  java: 'code',
  kt: 'code',
  swift: 'code',
  c: 'code',
  h: 'code',
  cpp: 'code',
  cc: 'code',
  hpp: 'code',
  cs: 'code',
  rb: 'code',
  php: 'code',
  lua: 'code',
  vue: 'code',
  svelte: 'code',
  dockerfile: 'code',
};

export function classifySpaceFileType(node: SpaceBrowserNode): SpaceFileTypeKind {
  if (node.nodeType === 'folder') {
    return 'folder';
  }
  const extension = (
    node.fileExtension?.trim().toLowerCase()
    || extractFileExtension(node.nodeName)
  );
  if (extension && EXTENSION_TYPE_MAP[extension]) {
    return EXTENSION_TYPE_MAP[extension];
  }
  const mime = (node.contentType ?? '').toLowerCase();
  if (mime) {
    if (mime.includes('pdf')) return 'pdf';
    if (mime.includes('spreadsheet') || mime.includes('excel') || mime.includes('csv')) {
      return 'spreadsheet';
    }
    if (mime.includes('presentation') || mime.includes('powerpoint')) {
      return 'presentation';
    }
    if (mime.includes('word') || mime.includes('document')) return 'document';
    if (mime.startsWith('image/')) return 'image';
    if (mime.startsWith('video/')) return 'video';
    if (mime.startsWith('audio/')) return 'audio';
    if (
      mime.includes('zip')
      || mime.includes('compressed')
      || mime.includes('archive')
      || mime.includes('tar')
      || mime.includes('gzip')
    ) {
      return 'archive';
    }
    if (
      mime.includes('json')
      || mime.includes('javascript')
      || mime.includes('typescript')
      || mime.includes('html')
      || mime.includes('xml')
      || mime.includes('yaml')
      || mime.includes('sql')
      || mime.includes('x-sh')
    ) {
      return 'code';
    }
    if (mime.startsWith('text/')) return 'text';
  }
  return 'other';
}

export function isDefaultSpaceFileFilter(filter: SpaceFileFilter): boolean {
  return (
    filter.types.length === 0
    && resolveModifiedRangeBounds(filter) === undefined
    && filter.owner === 'any'
  );
}

export function countSpaceFileFilterConditions(filter: SpaceFileFilter): number {
  let count = filter.types.length;
  if (resolveModifiedRangeBounds(filter) !== undefined) {
    count += 1;
  }
  if (filter.owner !== 'any') {
    count += 1;
  }
  return count;
}

export interface SpaceFileModifiedBounds {
  start?: number;
  end?: number;
}

export function resolveModifiedRangeBounds(
  filter: Pick<SpaceFileFilter, 'modified' | 'modifiedFrom' | 'modifiedTo'>,
  now: Date = new Date(),
): SpaceFileModifiedBounds | undefined {
  switch (filter.modified) {
    case 'today': {
      const start = startOfLocalDay(now);
      return { start: start.getTime(), end: start.getTime() + 24 * 60 * 60 * 1000 };
    }
    case 'last7days':
      return { start: now.getTime() - 7 * 24 * 60 * 60 * 1000 };
    case 'last30days':
      return { start: now.getTime() - 30 * 24 * 60 * 60 * 1000 };
    case 'thisYear': {
      const year = now.getFullYear();
      return {
        start: new Date(year, 0, 1).getTime(),
        end: new Date(year + 1, 0, 1).getTime(),
      };
    }
    case 'lastYear': {
      const year = now.getFullYear() - 1;
      return {
        start: new Date(year, 0, 1).getTime(),
        end: new Date(year + 1, 0, 1).getTime(),
      };
    }
    case 'custom': {
      const start = parseLocalDate(filter.modifiedFrom);
      const end = parseLocalDate(filter.modifiedTo);
      if (start === undefined && end === undefined) {
        return undefined;
      }
      const bounds: SpaceFileModifiedBounds = {};
      if (start !== undefined) bounds.start = start;
      if (end !== undefined) bounds.end = end + 24 * 60 * 60 * 1000;
      if (bounds.start !== undefined && bounds.end !== undefined && bounds.start > bounds.end) {
        return {
          start: bounds.end - 24 * 60 * 60 * 1000,
          end: bounds.start + 24 * 60 * 60 * 1000,
        };
      }
      return bounds;
    }
    case 'any':
    default:
      return undefined;
  }
}

export function createSpaceFileFilterMatcher(
  filter: SpaceFileFilter,
  context: SpaceFileFilterContext = {},
): (node: SpaceBrowserNode) => boolean {
  if (isDefaultSpaceFileFilter(filter)) {
    return () => true;
  }
  const typeSet = new Set(filter.types);
  const bounds = resolveModifiedRangeBounds(filter, context.now);
  const currentUserId = context.currentUserId;

  return (node: SpaceBrowserNode): boolean => {
    if (typeSet.size > 0 && !typeSet.has(classifySpaceFileType(node))) {
      return false;
    }
    if (filter.owner === 'mine' && (!currentUserId || node.createdBy !== currentUserId)) {
      return false;
    }
    if (bounds) {
      const updatedAt = Date.parse(node.updatedAt);
      if (Number.isNaN(updatedAt)) return false;
      if (bounds.start !== undefined && updatedAt < bounds.start) return false;
      if (bounds.end !== undefined && updatedAt >= bounds.end) return false;
    }
    return true;
  };
}

function extractFileExtension(fileName: string): string | undefined {
  const trimmed = fileName.trim().toLowerCase();
  const dotIndex = trimmed.lastIndexOf('.');
  if (dotIndex <= 0 || dotIndex === trimmed.length - 1) {
    return undefined;
  }
  return trimmed.slice(dotIndex + 1);
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function parseLocalDate(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year
    || parsed.getMonth() !== month - 1
    || parsed.getDate() !== day
  ) {
    return undefined;
  }
  return parsed.getTime();
}
