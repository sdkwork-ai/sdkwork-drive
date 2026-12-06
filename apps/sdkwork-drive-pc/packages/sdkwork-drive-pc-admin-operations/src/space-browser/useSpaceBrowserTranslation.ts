import { useCallback, useMemo } from 'react';
import { useTranslation as useDriveTranslation } from 'sdkwork-drive-pc-commons';

/**
 * Translation bridge for the space browser.
 *
 * `t` keeps the component's own `adminOperations.*` namespace; `tf` exposes the
 * shared `fileBrowser.*` dictionary so the type/date/source filter labels and
 * file-type buckets stay identical to the drive workspace instead of being
 * duplicated under the admin namespace.
 */
export function useSpaceBrowserTranslation() {
  const drive = useDriveTranslation();
  const t = useCallback(
    (key: string, params?: Record<string, string | number>) =>
      drive.t(`adminOperations.${key}`, params),
    [drive.t],
  );
  const tf = useCallback(
    (key: string, params?: Record<string, string | number>) =>
      drive.t(`fileBrowser.${key}`, params),
    [drive.t],
  );
  return useMemo(
    () => ({ language: drive.language, t, tf }),
    [drive.language, t, tf],
  );
}
