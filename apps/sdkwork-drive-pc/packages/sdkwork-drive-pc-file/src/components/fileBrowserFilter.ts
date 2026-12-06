import type { DriveFile } from "sdkwork-drive-pc-types";

/**
 * File-type buckets offered by the Drive filter panel.
 *
 * The buckets mirror the categories a commercial drive exposes (Google Drive,
 * OneDrive, Dropbox) rather than raw MIME types, because users search for
 * "spreadsheets" or "images", not for `application/vnd.openxmlformats-...`.
 */
export type DriveFileTypeKind =
  | "folder"
  | "document"
  | "spreadsheet"
  | "presentation"
  | "pdf"
  | "image"
  | "video"
  | "audio"
  | "archive"
  | "text"
  | "code"
  | "other";

export type DriveFileModifiedRange =
  | "any"
  | "today"
  | "last7days"
  | "last30days"
  | "thisYear"
  | "lastYear"
  | "custom";

export type DriveFileOwnerScope = "any" | "owned";

export interface DriveFileFilter {
  /** Multi-select file-type buckets. Empty means every type. */
  types: DriveFileTypeKind[];
  modified: DriveFileModifiedRange;
  /** Inclusive `YYYY-MM-DD` lower bound used by `modified === "custom"`. */
  modifiedFrom?: string;
  /** Inclusive `YYYY-MM-DD` upper bound used by `modified === "custom"`. */
  modifiedTo?: string;
  owner: DriveFileOwnerScope;
}

export interface DriveFileFilterContext {
  now?: Date;
  /** Signed-in user id; required by the "owned by me" scope. */
  currentUserId?: string;
}

export interface DriveFileFilterTypeOption {
  kind: DriveFileTypeKind;
  /** i18n key resolved by the caller so this module stays UI-framework free. */
  labelKey: string;
}

/** Translation lookup compatible with `useTranslation().t`. */
export type DriveFileFilterTranslate = (
  key: string,
  params?: Record<string, string | number>,
) => string;

export const DRIVE_FILE_FILTER_TYPE_OPTIONS: ReadonlyArray<DriveFileFilterTypeOption> = [
  { kind: "folder", labelKey: "fileBrowser.fileTypeFolder" },
  { kind: "document", labelKey: "fileBrowser.fileTypeDocument" },
  { kind: "spreadsheet", labelKey: "fileBrowser.fileTypeSpreadsheet" },
  { kind: "presentation", labelKey: "fileBrowser.fileTypePresentation" },
  { kind: "image", labelKey: "fileBrowser.fileTypeImage" },
  { kind: "video", labelKey: "fileBrowser.fileTypeVideo" },
  { kind: "text", labelKey: "fileBrowser.fileTypeText" },
  { kind: "code", labelKey: "fileBrowser.fileTypeCode" },
  { kind: "pdf", labelKey: "fileBrowser.fileTypePdf" },
  { kind: "archive", labelKey: "fileBrowser.fileTypeArchive" },
  { kind: "audio", labelKey: "fileBrowser.fileTypeAudio" },
  { kind: "other", labelKey: "fileBrowser.fileTypeOther" },
];

export const DEFAULT_DRIVE_FILE_FILTER: DriveFileFilter = {
  types: [],
  modified: "any",
  owner: "any",
};

export function resolveDriveFileTypeLabel(
  kind: DriveFileTypeKind,
  t: DriveFileFilterTranslate,
): string {
  const option = DRIVE_FILE_FILTER_TYPE_OPTIONS.find((candidate) => candidate.kind === kind);
  return option ? t(option.labelKey) : kind;
}

/** Human label for the active date condition, e.g. "Last 7 days". */
export function resolveDriveFileModifiedLabel(
  filter: Pick<DriveFileFilter, "modified" | "modifiedFrom" | "modifiedTo">,
  t: DriveFileFilterTranslate,
  now: Date = new Date(),
): string | undefined {
  const currentYear = now.getFullYear();
  switch (filter.modified) {
    case "today":
      return t("fileBrowser.filters.today");
    case "last7days":
      return t("fileBrowser.filters.last7days");
    case "last30days":
      return t("fileBrowser.filters.last30days");
    case "thisYear":
      return t("fileBrowser.filters.thisYear", { year: currentYear });
    case "lastYear":
      return t("fileBrowser.filters.lastYear", { year: currentYear - 1 });
    case "custom": {
      if (!filter.modifiedFrom && !filter.modifiedTo) {
        return undefined;
      }
      if (filter.modifiedFrom && filter.modifiedTo) {
        return `${filter.modifiedFrom} – ${filter.modifiedTo}`;
      }
      return filter.modifiedFrom
        ? t("fileBrowser.filters.customFrom", { date: filter.modifiedFrom })
        : t("fileBrowser.filters.customTo", { date: filter.modifiedTo ?? "" });
    }
    case "any":
    default:
      return undefined;
  }
}

const EXTENSION_TYPE_MAP: Readonly<Record<string, DriveFileTypeKind>> = {
  // Documents
  doc: "document",
  docx: "document",
  docm: "document",
  dot: "document",
  dotx: "document",
  odt: "document",
  ott: "document",
  pages: "document",
  rtf: "document",
  wps: "document",
  // Spreadsheets
  xls: "spreadsheet",
  xlsx: "spreadsheet",
  xlsm: "spreadsheet",
  xlsb: "spreadsheet",
  ods: "spreadsheet",
  ots: "spreadsheet",
  numbers: "spreadsheet",
  csv: "spreadsheet",
  tsv: "spreadsheet",
  // Presentations
  ppt: "presentation",
  pptx: "presentation",
  pptm: "presentation",
  odp: "presentation",
  otp: "presentation",
  key: "presentation",
  // PDF
  pdf: "pdf",
  // Images
  png: "image",
  jpg: "image",
  jpeg: "image",
  jfif: "image",
  gif: "image",
  webp: "image",
  svg: "image",
  heic: "image",
  heif: "image",
  avif: "image",
  bmp: "image",
  tif: "image",
  tiff: "image",
  ico: "image",
  // Video
  mp4: "video",
  m4v: "video",
  mov: "video",
  webm: "video",
  mkv: "video",
  avi: "video",
  wmv: "video",
  flv: "video",
  mpg: "video",
  mpeg: "video",
  ogv: "video",
  // Audio
  mp3: "audio",
  wav: "audio",
  flac: "audio",
  aac: "audio",
  ogg: "audio",
  oga: "audio",
  m4a: "audio",
  wma: "audio",
  opus: "audio",
  // Archives
  zip: "archive",
  rar: "archive",
  "7z": "archive",
  tar: "archive",
  gz: "archive",
  tgz: "archive",
  bz2: "archive",
  xz: "archive",
  zst: "archive",
  // Plain text
  txt: "text",
  text: "text",
  md: "text",
  markdown: "text",
  mdx: "text",
  rst: "text",
  log: "text",
  tex: "text",
  // Source code and structured markup
  js: "code",
  jsx: "code",
  ts: "code",
  tsx: "code",
  mjs: "code",
  cjs: "code",
  json: "code",
  jsonc: "code",
  yaml: "code",
  yml: "code",
  toml: "code",
  ini: "code",
  conf: "code",
  html: "code",
  htm: "code",
  xhtml: "code",
  css: "code",
  scss: "code",
  sass: "code",
  less: "code",
  xml: "code",
  sql: "code",
  sh: "code",
  bash: "code",
  ps1: "code",
  bat: "code",
  py: "code",
  rs: "code",
  go: "code",
  java: "code",
  kt: "code",
  swift: "code",
  c: "code",
  h: "code",
  cpp: "code",
  cc: "code",
  hpp: "code",
  cs: "code",
  rb: "code",
  php: "code",
  lua: "code",
  vue: "code",
  svelte: "code",
  dockerfile: "code",
};

/** Resolves the single type bucket a file belongs to. */
export function classifyDriveFileType(
  file: Pick<DriveFile, "type" | "mimeType" | "name">,
): DriveFileTypeKind {
  if (file.type === "folder") {
    return "folder";
  }

  const extension = extractFileExtension(file.name);
  if (extension && EXTENSION_TYPE_MAP[extension]) {
    return EXTENSION_TYPE_MAP[extension];
  }

  const mime = (file.mimeType ?? "").toLowerCase();
  if (mime) {
    if (mime.includes("pdf")) {
      return "pdf";
    }
    if (mime.includes("spreadsheet") || mime.includes("excel") || mime.includes("csv")) {
      return "spreadsheet";
    }
    if (mime.includes("presentation") || mime.includes("powerpoint")) {
      return "presentation";
    }
    if (mime.includes("word") || mime.includes("document")) {
      return "document";
    }
    if (mime.startsWith("image/")) {
      return "image";
    }
    if (mime.startsWith("video/")) {
      return "video";
    }
    if (mime.startsWith("audio/")) {
      return "audio";
    }
    if (
      mime.includes("zip")
      || mime.includes("compressed")
      || mime.includes("archive")
      || mime.includes("tar")
      || mime.includes("gzip")
    ) {
      return "archive";
    }
    if (
      mime.includes("json")
      || mime.includes("javascript")
      || mime.includes("typescript")
      || mime.includes("html")
      || mime.includes("xml")
      || mime.includes("yaml")
      || mime.includes("sql")
      || mime.includes("x-sh")
    ) {
      return "code";
    }
    if (mime.startsWith("text/")) {
      return "text";
    }
  }

  return "other";
}

/** True when the filter would not remove any row. */
export function isDefaultDriveFileFilter(filter: DriveFileFilter): boolean {
  return (
    filter.types.length === 0
    && resolveModifiedRangeBounds(filter) === undefined
    && filter.owner === "any"
  );
}

/**
 * Number of independent conditions the filter applies.
 *
 * Used by the toolbar badge, so a type multi-select counts as one condition
 * per selected type while the date and owner each count once.
 */
export function countDriveFileFilterConditions(filter: DriveFileFilter): number {
  let count = filter.types.length;
  if (resolveModifiedRangeBounds(filter) !== undefined) {
    count += 1;
  }
  if (filter.owner !== "any") {
    count += 1;
  }
  return count;
}

export interface DriveFileModifiedBounds {
  /** Inclusive lower boundary in epoch milliseconds. */
  start?: number;
  /** Exclusive upper boundary in epoch milliseconds. */
  end?: number;
}

/**
 * Computes the epoch-millisecond window for a relative date range.
 *
 * Returns `undefined` when the range is unbounded (`any`, or `custom` without a
 * usable date), which keeps "no date condition" distinct from "everything
 * filtered out".
 */
export function resolveModifiedRangeBounds(
  filter: Pick<DriveFileFilter, "modified" | "modifiedFrom" | "modifiedTo">,
  now: Date = new Date(),
): DriveFileModifiedBounds | undefined {
  switch (filter.modified) {
    case "today": {
      const start = startOfLocalDay(now);
      return { start: start.getTime(), end: start.getTime() + 24 * 60 * 60 * 1000 };
    }
    case "last7days":
      return { start: now.getTime() - 7 * 24 * 60 * 60 * 1000 };
    case "last30days":
      return { start: now.getTime() - 30 * 24 * 60 * 60 * 1000 };
    case "thisYear": {
      const year = now.getFullYear();
      return {
        start: new Date(year, 0, 1).getTime(),
        end: new Date(year + 1, 0, 1).getTime(),
      };
    }
    case "lastYear": {
      const year = now.getFullYear() - 1;
      return {
        start: new Date(year, 0, 1).getTime(),
        end: new Date(year + 1, 0, 1).getTime(),
      };
    }
    case "custom": {
      const start = parseLocalDate(filter.modifiedFrom);
      const end = parseLocalDate(filter.modifiedTo);
      if (start === undefined && end === undefined) {
        return undefined;
      }
      const bounds: DriveFileModifiedBounds = {};
      if (start !== undefined) {
        bounds.start = start;
      }
      if (end !== undefined) {
        // The selected end date is inclusive for the user, so the comparison
        // upper bound is the following midnight.
        bounds.end = end + 24 * 60 * 60 * 1000;
      }
      if (bounds.start !== undefined && bounds.end !== undefined && bounds.start > bounds.end) {
        // A reversed range is user error; treat it as "no date condition"
        // instead of silently returning zero rows.
        return { start: bounds.end - 24 * 60 * 60 * 1000, end: bounds.start + 24 * 60 * 60 * 1000 };
      }
      return bounds;
    }
    case "any":
    default:
      return undefined;
  }
}

/**
 * Builds a per-file predicate once per render so date boundaries and the type
 * set are not recomputed for every row.
 */
export function createDriveFileFilterMatcher(
  filter: DriveFileFilter,
  context: DriveFileFilterContext = {},
): (file: DriveFile) => boolean {
  if (isDefaultDriveFileFilter(filter)) {
    return () => true;
  }

  const typeSet = new Set(filter.types);
  const bounds = resolveModifiedRangeBounds(filter, context.now);
  const currentUserId = context.currentUserId;

  return (file: DriveFile): boolean => {
    if (typeSet.size > 0 && !typeSet.has(classifyDriveFileType(file))) {
      return false;
    }
    if (filter.owner === "owned") {
      if (!currentUserId || file.ownerId !== currentUserId) {
        return false;
      }
    }
    if (bounds) {
      const updatedAt = Date.parse(file.updatedAt);
      if (Number.isNaN(updatedAt)) {
        return false;
      }
      if (bounds.start !== undefined && updatedAt < bounds.start) {
        return false;
      }
      if (bounds.end !== undefined && updatedAt >= bounds.end) {
        return false;
      }
    }
    return true;
  };
}

/** Convenience single-file check; prefer the matcher for list rendering. */
export function matchesDriveFileFilter(
  file: DriveFile,
  filter: DriveFileFilter,
  context: DriveFileFilterContext = {},
): boolean {
  return createDriveFileFilterMatcher(filter, context)(file);
}

function extractFileExtension(fileName: string): string | undefined {
  const trimmed = fileName.trim().toLowerCase();
  const dotIndex = trimmed.lastIndexOf(".");
  if (dotIndex <= 0 || dotIndex === trimmed.length - 1) {
    return undefined;
  }
  return trimmed.slice(dotIndex + 1);
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Parses an `<input type="date">` value (`YYYY-MM-DD`) as local midnight. */
function parseLocalDate(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) {
    return undefined;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return undefined;
  }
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
