/**
 * Scan-target parsing for the Drive mini program.
 *
 * A 普通链接二维码 launch carries the whole landing URL in `q`; a URL Link
 * launch carries the same values as direct query parameters. Keeping the
 * parsing here (instead of inside the page) makes it testable without a WeChat
 * runtime.
 */

export interface ScanUploadTarget {
  spaceId: string;
  folderId: string;
  token: string;
  purpose: string;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function parseQuery(raw: string): Record<string, string> {
  const params: Record<string, string> = {};
  for (const part of raw.split('&')) {
    if (part === '') {
      continue;
    }
    const separator = part.indexOf('=');
    const key = separator < 0 ? part : part.slice(0, separator);
    const value = separator < 0 ? '' : part.slice(separator + 1);
    if (key !== '') {
      params[safeDecode(key)] = safeDecode(value);
    }
  }
  return params;
}

/**
 * Read the scan target out of the mini-program launch options.
 * @param options - page `onLoad` options.
 * @returns the target, or null when space, folder or token is missing.
 */
export function parseScanUploadTarget(
  options: Record<string, string | undefined>,
): ScanUploadTarget | null {
  let params: Record<string, string> = {};
  const q = typeof options.q === 'string' ? safeDecode(options.q) : '';
  if (q !== '') {
    const separator = q.indexOf('?');
    const hash = q.indexOf('#');
    const start = separator >= 0 ? separator : hash;
    const rawQuery = start >= 0 ? q.slice(start + 1) : q;
    params = parseQuery(rawQuery.split('#').join('&'));
  }
  for (const key of ['s', 'f', 't', 'p']) {
    const direct = options[key];
    if (typeof direct === 'string' && direct !== '') {
      params[key] = direct;
    }
  }
  const spaceId = (params.s ?? '').trim();
  const folderId = (params.f ?? '').trim();
  const token = (params.t ?? '').trim();
  if (spaceId === '' || folderId === '' || token === '') {
    return null;
  }
  return { spaceId, folderId, token, purpose: (params.p ?? 'cover').trim() || 'cover' };
}
