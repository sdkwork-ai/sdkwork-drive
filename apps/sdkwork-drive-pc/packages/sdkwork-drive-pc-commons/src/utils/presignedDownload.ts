/** A vendor pre-signed download grant. */
export interface PresignedDownloadGrant {
  url: string;
  method: string;
  headers: Record<string, string>;
}

/**
 * 把一个预签名下载授权交给浏览器。
 *
 * 优先 `fetch` 后转 blob：这样 `headers`（签名的一部分）能原样带上，文件名也能
 * 通过 `<a download>` 落地。厂商桶未配置 CORS 时 `fetch` 会失败，此时退回直接
 * 导航到预签名 URL——浏览器仍会下载，只是文件名由厂商的响应头决定。
 *
 * 延迟 60 秒再释放 object URL：部分浏览器在同步 revoke 之后会中断尚未开始的下载。
 */
export async function downloadPresignedGrant(
  grant: PresignedDownloadGrant,
  fileName: string,
): Promise<void> {
  if (!grant.url) {
    throw new Error('presigned download grant carries no url');
  }
  try {
    const response = await fetch(grant.url, {
      method: grant.method || 'GET',
      headers: grant.headers,
    });
    if (!response.ok) {
      throw new Error(`presigned download failed with HTTP ${response.status}`);
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    triggerAnchor(objectUrl, fileName, false);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  } catch {
    // CORS / network failure: the signed URL itself is still valid, so let the
    // browser navigate to it instead of turning a usable grant into an error.
    triggerAnchor(grant.url, fileName, true);
  }
}

function triggerAnchor(url: string, fileName: string, newTab: boolean): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  if (newTab) {
    anchor.target = '_blank';
    anchor.rel = 'noreferrer';
  }
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}
