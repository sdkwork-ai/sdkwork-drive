import {
  DRIVE_DEFAULT_LOCALE,
  DRIVE_FALLBACK_LOCALE,
  DRIVE_LANGUAGE_STORAGE_KEY,
  applyDriveDocumentLocale,
  resolveDriveLocale,
  type DriveLocaleResolution,
} from 'sdkwork-drive-pc-commons';

/**
 * Read the explicit interface-language preference written by the settings UI.
 *
 * Storage can be unavailable (sandboxed WebView, disabled cookies, private
 * mode); detection then continues with the browser and operating-system
 * signals instead of failing the boot.
 */
function readStoredLanguagePreference(): string | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  try {
    return window.localStorage.getItem(DRIVE_LANGUAGE_STORAGE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Resolve the interface language shared by the renderer bootstrap, the IAM SDK
 * transports, and the bootstrap-failure shell.
 *
 * These three surfaces must agree: a failure page written in a different
 * language than the app the user just opened reads as a bug, and an
 * `Accept-Language` value that disagrees with the visible copy makes backend
 * problem details arrive in the wrong language.
 */
export function resolveDriveInterfaceLocale(): DriveLocaleResolution {
  return resolveDriveLocale({
    preference: readStoredLanguagePreference(),
    appDefaultLocale: DRIVE_DEFAULT_LOCALE,
    fallbackLocale: DRIVE_FALLBACK_LOCALE,
  });
}

/**
 * Apply the detected language to the document root before the first render.
 *
 * `LanguageProvider` re-applies it on mount and whenever the language changes;
 * doing it here keeps the static `index.html` fallback from flashing the wrong
 * `lang` while the runtime boots.
 */
export function applyDriveInterfaceLocale(): DriveLocaleResolution {
  const resolution = resolveDriveInterfaceLocale();
  applyDriveDocumentLocale(resolution.locale);
  return resolution;
}
