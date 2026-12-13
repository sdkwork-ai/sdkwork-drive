/**
 * Renderer locale detection for the Drive PC shell.
 *
 * `I18N_SPEC.md` §2 puts locale selection at the runtime/bootstrap boundary and
 * fixes the fallback order; this module is that boundary for the browser and
 * desktop WebView renderer. It stays framework-free and never reads preference
 * storage itself, so the shell injects both the storage handle and the trusted
 * host runtime locale.
 *
 * Signals, most specific first:
 *
 * 1. explicit user preference (`sdkwork-ui-language`),
 * 2. trusted host runtime locale (an embedding shell or desktop host owns the
 *    whole chain there, including its own user-preference lookup),
 * 3. browser language preferences: `navigator.languages` is the renderer's
 *    `Accept-Language` equivalent and, in Chromium/WebView2/WebKit/Firefox,
 *    starts with the languages the operating system is configured with,
 * 4. operating-system locale reported by the JavaScript ICU default
 *    (`Intl.DateTimeFormat().resolvedOptions().locale`), which still answers
 *    when a WebView exposes an empty `navigator.languages` list,
 * 5. application `defaultLocale`,
 * 6. explicit `fallbackLocale`.
 *
 * Only `en-US` and `zh-CN` catalogs ship today (`I18N_SPEC.md` §1). Every
 * English and Chinese variant therefore maps onto the single shipped catalog
 * for that language: a `zh-Hant`/`zh-TW`/`zh-HK` reader gets the Simplified
 * catalog rather than untranslated English. Adding a locale means adding its
 * catalog, its alias rows here, and its `DRIVE_SUPPORTED_LOCALES` entry.
 */

/** Product-approved locale list, in the order the shell presents it. */
export const DRIVE_SUPPORTED_LOCALES = ['en-US', 'zh-CN'] as const;

/** A locale the renderer ships a message catalog for. */
export type DriveLocale = (typeof DRIVE_SUPPORTED_LOCALES)[number];

/** Application `defaultLocale` when no preference or system signal resolves. */
export const DRIVE_DEFAULT_LOCALE: DriveLocale = 'en-US';

/** Explicit `fallbackLocale` used after the application default. */
export const DRIVE_FALLBACK_LOCALE: DriveLocale = 'en-US';

/** Preference key shared with the bootstrap-failure shell and the settings UI. */
export const DRIVE_LANGUAGE_STORAGE_KEY = 'sdkwork-ui-language';

/** Host platform family, derived from the renderer's user-agent hints. */
export type DrivePlatform = 'windows' | 'macos' | 'linux' | 'android' | 'ios' | 'unknown';

/**
 * Where the effective locale came from. Members align with the
 * `WebLocaleContext.source` vocabulary in `I18N_SPEC.md` §3; `host-runtime`
 * names the trusted host runtime locale tier.
 */
export type DriveLocaleSource =
  | 'user-preference'
  | 'host-runtime'
  | 'accept-language'
  | 'system-default'
  | 'app-default';

/** Effective locale plus the evidence that produced it, for diagnostics. */
export interface DriveLocaleResolution {
  locale: DriveLocale;
  source: DriveLocaleSource;
  /** Raw tags consulted, in priority order, with duplicates removed. */
  candidates: readonly string[];
  platform: DrivePlatform;
  /** Operating-system locale reported by ICU, when the runtime exposes one. */
  osLocale?: string;
}

/** Locale-bearing signals read from the renderer environment. */
export interface DriveLocaleSignals {
  browserLanguages: readonly string[];
  osLocale?: string;
  platform: DrivePlatform;
}

/** Structural shape of the browser fields this module reads. */
export interface DriveLocaleNavigatorLike {
  language?: string | null;
  languages?: readonly string[] | null;
  /** Legacy Internet Explorer / Edge alias for `language`. */
  userLanguage?: string | null;
  platform?: string | null;
  userAgent?: string | null;
  userAgentData?: { platform?: string | null } | null;
}

/** Injectable renderer environment; omitted fields fall back to globals. */
export interface DriveLocaleTarget {
  navigator?: DriveLocaleNavigatorLike | null;
}

/**
 * Language-variant aliases. Keys are normalized (trimmed, `_` folded to `-`,
 * lower-cased) tags; values name the shipped catalog.
 */
const LOCALE_ALIASES: Readonly<Record<string, DriveLocale>> = {
  'en': 'en-US',
  'en-us': 'en-US',
  'en-gb': 'en-US',
  'en-au': 'en-US',
  'en-ca': 'en-US',
  'en-ie': 'en-US',
  'en-in': 'en-US',
  'en-nz': 'en-US',
  'en-sg': 'en-US',
  'en-za': 'en-US',
  'zh': 'zh-CN',
  'zh-cn': 'zh-CN',
  'zh-sg': 'zh-CN',
  'zh-my': 'zh-CN',
  'zh-hans': 'zh-CN',
  'zh-hans-cn': 'zh-CN',
  'zh-hans-sg': 'zh-CN',
  // Traditional Chinese has no separate catalog yet, so it maps onto the
  // shipped Simplified one instead of falling through to English.
  'zh-hant': 'zh-CN',
  'zh-hant-hk': 'zh-CN',
  'zh-hant-mo': 'zh-CN',
  'zh-hant-tw': 'zh-CN',
  'zh-hk': 'zh-CN',
  'zh-mo': 'zh-CN',
  'zh-tw': 'zh-CN',
};

/** Last-resort language-level defaults for tags such as `en-Latn-GB`. */
const LANGUAGE_DEFAULT_LOCALES: Readonly<Record<string, DriveLocale>> = {
  en: 'en-US',
  zh: 'zh-CN',
};

/** Languages written right to left, used to set the document direction. */
const RTL_LANGUAGES: ReadonlySet<string> = new Set([
  'ar',
  'arc',
  'ckb',
  'dv',
  'fa',
  'he',
  'iw',
  'ku',
  'ps',
  'sd',
  'ug',
  'ur',
  'yi',
]);

/**
 * Fold a raw BCP 47 tag, an `Accept-Language` list, or a legacy Windows locale
 * name into its primary language subtag.
 *
 * `"zh_CN"`, `"zh-Hans-CN"`, `"zh-CN,zh;q=0.9"`, and `"zh-CN;q=0.9"` all yield a
 * usable tag; an unparseable value yields `undefined` instead of throwing.
 */
function readPrimaryLanguageTag(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const primary = value.split(',')[0]?.split(';')[0]?.trim() ?? '';
  if (!primary) {
    return undefined;
  }
  const normalized = primary.replace(/_/gu, '-').toLowerCase();
  if (!/^[a-z0-9-]+$/u.test(normalized)) {
    return undefined;
  }
  return normalized;
}

/** Canonicalize a tag through ICU when the runtime provides it. */
function canonicalizeLanguageTag(tag: string): string | undefined {
  try {
    const canonical = Intl.getCanonicalLocales(tag)[0];
    return typeof canonical === 'string' ? canonical.toLowerCase() : undefined;
  } catch {
    // `Intl.getCanonicalLocales` throws on structurally invalid tags; a bare
    // language subtag such as `zh` is still usable without ICU.
    return undefined;
  }
}

/**
 * Normalize a locale tag to a shipped catalog.
 *
 * Returns `undefined` when the tag names a language this shell has no catalog
 * for, so callers can continue down the fallback chain instead of guessing.
 */
export function normalizeDriveLocale(
  value: string | null | undefined,
): DriveLocale | undefined {
  const tag = readPrimaryLanguageTag(value);
  if (!tag) {
    return undefined;
  }

  const alias = LOCALE_ALIASES[tag] ?? LOCALE_ALIASES[canonicalizeLanguageTag(tag) ?? ''];
  if (alias) {
    return alias;
  }

  const language = (canonicalizeLanguageTag(tag) ?? tag).split('-')[0] ?? '';
  return LANGUAGE_DEFAULT_LOCALES[language];
}

/** Read the structural navigator surface, preferring an injected target. */
function readNavigatorScope(
  target?: DriveLocaleTarget,
): DriveLocaleNavigatorLike | undefined {
  if (target) {
    return target.navigator ?? undefined;
  }
  if (typeof navigator === 'undefined') {
    return undefined;
  }
  return navigator as unknown as DriveLocaleNavigatorLike;
}

/**
 * Read the operating-system locale through ICU.
 *
 * `Intl.DateTimeFormat()` resolves against the runtime's default locale, which
 * Chromium, WebView2, WebKit, and Firefox derive from the operating system
 * configuration. It is the most reliable OS signal available to a renderer.
 */
export function readOperatingSystemLocale(): string | undefined {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    return typeof locale === 'string' && locale.trim() ? locale.trim() : undefined;
  } catch {
    return undefined;
  }
}

/** Classify the host platform family from user-agent hints. */
export function detectDrivePlatform(target?: DriveLocaleTarget): DrivePlatform {
  const scope = readNavigatorScope(target);
  if (!scope) {
    return 'unknown';
  }
  const userAgentDataPlatform = scope.userAgentData?.platform ?? '';
  const navigatorPlatform = scope.platform ?? '';
  const explicitPlatform = userAgentDataPlatform || navigatorPlatform;
  const userAgent = scope.userAgent ?? '';
  const haystack = `${explicitPlatform} ${userAgent}`;

  // Android and iOS user agents also mention Linux/macOS, so they come first.
  if (/android/iu.test(haystack)) {
    return 'android';
  }
  if (/iphone|ipad|ipod/iu.test(haystack)) {
    return 'ios';
  }
  if (/win/iu.test(explicitPlatform) || /windows/iu.test(userAgent)) {
    return 'windows';
  }
  if (/mac/iu.test(explicitPlatform) || /mac os x|macintosh/iu.test(userAgent)) {
    return 'macos';
  }
  if (/linux|x11|cros/iu.test(haystack)) {
    return 'linux';
  }
  return 'unknown';
}

/**
 * Read every language signal the renderer exposes.
 *
 * `navigator.languages` keeps the user's ordered preference list; `language`
 * and the legacy `userLanguage` are appended so a spoofed or empty list still
 * yields the browser's active locale.
 */
export function readDriveLocaleSignals(target?: DriveLocaleTarget): DriveLocaleSignals {
  const scope = readNavigatorScope(target);
  const browserLanguages = [
    ...(scope?.languages ?? []),
    scope?.language,
    scope?.userLanguage,
  ].filter(
    (tag): tag is string => typeof tag === 'string' && tag.trim().length > 0,
  );

  return {
    browserLanguages: [...new Set(browserLanguages)],
    osLocale: readOperatingSystemLocale(),
    platform: detectDrivePlatform(target),
  };
}

/** Inputs for {@link resolveDriveLocale}. */
export interface ResolveDriveLocaleOptions {
  /** Explicit user preference read from the shared preference storage. */
  preference?: string | null;
  /** Locale the embedding host runtime reports or pushes. */
  hostLocale?: string | null;
  /** Application `defaultLocale`. */
  appDefaultLocale?: string | null;
  /** Explicit `fallbackLocale`; defaults to {@link DRIVE_FALLBACK_LOCALE}. */
  fallbackLocale?: string | null;
  /** Pre-read signals; useful for tests and for hosts that own detection. */
  signals?: DriveLocaleSignals;
  /** Injectable renderer environment; defaults to the global `navigator`. */
  target?: DriveLocaleTarget;
}

/**
 * Resolve the effective renderer locale through the standard fallback chain.
 *
 * Unsupported tags never become an ad hoc per-component decision: each tier is
 * normalized first, and a tier that cannot supply a shipped catalog is skipped.
 */
export function resolveDriveLocale(
  options: ResolveDriveLocaleOptions = {},
): DriveLocaleResolution {
  const signals = options.signals ?? readDriveLocaleSignals(options.target);
  const rawCandidates = [
    options.preference,
    options.hostLocale,
    ...signals.browserLanguages,
    signals.osLocale,
    options.appDefaultLocale,
    options.fallbackLocale,
  ].filter((tag): tag is string => typeof tag === 'string' && tag.trim().length > 0);

  const build = (
    locale: DriveLocale,
    source: DriveLocaleSource,
  ): DriveLocaleResolution => ({
    locale,
    source,
    candidates: [...new Set(rawCandidates)],
    platform: signals.platform,
    osLocale: signals.osLocale,
  });

  const preference = normalizeDriveLocale(options.preference);
  if (preference) {
    return build(preference, 'user-preference');
  }

  const hostLocale = normalizeDriveLocale(options.hostLocale);
  if (hostLocale) {
    return build(hostLocale, 'host-runtime');
  }

  for (const tag of signals.browserLanguages) {
    const locale = normalizeDriveLocale(tag);
    if (locale) {
      return build(locale, 'accept-language');
    }
  }

  const osLocale = normalizeDriveLocale(signals.osLocale);
  if (osLocale) {
    return build(osLocale, 'system-default');
  }

  const appDefault = normalizeDriveLocale(options.appDefaultLocale);
  if (appDefault) {
    return build(appDefault, 'app-default');
  }

  return build(normalizeDriveLocale(options.fallbackLocale) ?? DRIVE_FALLBACK_LOCALE, 'app-default');
}

/** Text direction for a locale tag; unknown tags default to left-to-right. */
export function resolveDriveDocumentDirection(
  locale: string | null | undefined,
): 'ltr' | 'rtl' {
  const language =
    normalizeDriveLocale(locale)?.split('-')[0] ??
    readPrimaryLanguageTag(locale)?.split('-')[0] ??
    '';
  return RTL_LANGUAGES.has(language) ? 'rtl' : 'ltr';
}

/**
 * Project the effective locale onto the document root.
 *
 * `lang` drives screen-reader pronunciation, hyphenation, and CSS `:lang()`
 * rules; `dir` keeps the layout contract explicit for future right-to-left
 * catalogs. The document is touched only when a value changes.
 */
export function applyDriveDocumentLocale(
  locale: string | null | undefined,
  documentRef?: Pick<Document, 'documentElement'> | null,
): DriveLocale {
  const resolved = normalizeDriveLocale(locale) ?? DRIVE_DEFAULT_LOCALE;
  const documentScope =
    documentRef ?? (typeof document === 'undefined' ? undefined : document);
  const element = documentScope?.documentElement;
  if (element) {
    const direction = resolveDriveDocumentDirection(resolved);
    if (element.lang !== resolved) {
      element.lang = resolved;
    }
    if (element.dir !== direction) {
      element.dir = direction;
    }
  }
  return resolved;
}

/**
 * Follow operating-system or browser language changes while the shell is open.
 *
 * Chromium, WebView2, and Firefox fire `languagechange`; engines that do not
 * simply never call the listener, leaving the initial detection in effect.
 */
export function subscribeDriveLanguageChange(
  listener: () => void,
  target?: Window | null,
): () => void {
  const windowScope =
    target ?? (typeof window === 'undefined' ? undefined : window);
  if (!windowScope) {
    return () => undefined;
  }
  const handleLanguageChange = () => {
    listener();
  };
  windowScope.addEventListener('languagechange', handleLanguageChange);
  return () => {
    windowScope.removeEventListener('languagechange', handleLanguageChange);
  };
}
