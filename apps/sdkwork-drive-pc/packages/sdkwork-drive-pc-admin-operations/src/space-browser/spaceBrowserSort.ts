import type {
  SpaceBrowserNode,
  SpaceBrowserSortField,
  SpaceBrowserSortOrder,
} from './types';

const NAME_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

function normalizeIntegerText(value: string): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) {
    return '0';
  }
  const negative = trimmed.startsWith('-');
  const digits = (negative ? trimmed.slice(1) : trimmed).replace(/^0+(?=\d)/u, '');
  if (!digits) {
    return '0';
  }
  return negative ? `-${digits}` : digits;
}

function compareDecimalDigits(left: string, right: string): number {
  if (left.length !== right.length) {
    return left.length < right.length ? -1 : 1;
  }
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

/**
 * Orders two int64 wire strings without converting them to `number`.
 *
 * `contentLength` can exceed `Number.MAX_SAFE_INTEGER`; comparing the decimal
 * text by sign, digit length, then lexicographic order stays exact.
 */
export function compareInt64Text(left: string, right: string): number {
  const normalizedLeft = normalizeIntegerText(left);
  const normalizedRight = normalizeIntegerText(right);
  const leftNegative = normalizedLeft.startsWith('-');
  const rightNegative = normalizedRight.startsWith('-');
  if (leftNegative !== rightNegative) {
    return leftNegative ? -1 : 1;
  }
  const leftDigits = leftNegative ? normalizedLeft.slice(1) : normalizedLeft;
  const rightDigits = rightNegative ? normalizedRight.slice(1) : normalizedRight;
  const magnitude = compareDecimalDigits(leftDigits, rightDigits);
  return leftNegative ? -magnitude : magnitude;
}

function compareByField(
  left: SpaceBrowserNode,
  right: SpaceBrowserNode,
  field: SpaceBrowserSortField,
): number {
  switch (field) {
    case 'modified':
      return Date.parse(left.updatedAt || '') - Date.parse(right.updatedAt || '');
    case 'size':
      return compareInt64Text(left.contentLength, right.contentLength);
    case 'type':
      return NAME_COLLATOR.compare(
        left.contentTypeGroup ?? left.nodeType,
        right.contentTypeGroup ?? right.nodeType,
      );
    case 'owner':
      return NAME_COLLATOR.compare(left.ownerSubjectId, right.ownerSubjectId);
    case 'name':
    default:
      return NAME_COLLATOR.compare(left.nodeName, right.nodeName);
  }
}

function isFolder(node: SpaceBrowserNode): boolean {
  return node.nodeType === 'folder';
}

/**
 * Sorts one loaded page for display.
 *
 * Folders stay above files regardless of direction (the drive convention), and
 * the selected field controls the order inside each group. Server pagination is
 * cursor-based, so this sorts the page the operator can already see; the next
 * page is requested with the same filter and appended.
 */
export function sortSpaceNodes(
  nodes: readonly SpaceBrowserNode[],
  field: SpaceBrowserSortField,
  order: SpaceBrowserSortOrder,
): SpaceBrowserNode[] {
  return [...nodes].sort((left, right) => {
    if (isFolder(left) !== isFolder(right)) {
      return isFolder(left) ? -1 : 1;
    }
    const compared = compareByField(left, right, field);
    if (compared !== 0) {
      return order === 'asc' ? compared : -compared;
    }
    return NAME_COLLATOR.compare(left.id, right.id);
  });
}
