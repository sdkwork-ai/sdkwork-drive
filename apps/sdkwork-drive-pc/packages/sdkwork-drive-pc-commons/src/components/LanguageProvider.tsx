import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import enUS from '../i18n/en-US/drive/commons';
import zhCN from '../i18n/zh-CN/drive/commons';
import {
  applyDriveDocumentLocale,
  normalizeDriveLocale,
  resolveDriveLocale,
  subscribeDriveLanguageChange,
  type DriveLocaleSource,
} from '../locale/driveLocaleDetection';
import {
  readPreference,
  writePreference,
  type PreferenceStorage,
} from './preferenceStorage';

export type Language = 'en-US' | 'zh-CN';

const languages = { 'en-US': enUS, 'zh-CN': zhCN };

interface LanguageResolution {
  locale: Language;
  source: DriveLocaleSource;
}

interface ResolveLanguageResolutionOptions {
  defaultLanguage: Language;
  fallbackLanguage: Language;
  preferenceStorage?: PreferenceStorage;
  storageKey: string;
  resolveHostLanguage?: () => string;
}

/**
 * Resolve the starting locale for one provider mount.
 *
 * A trusted host runtime owns the whole fallback chain when it is present (its
 * own user-preference lookup already ran, and it pushes later changes through
 * `subscribeHostLanguage`). Otherwise the renderer detects the language from the
 * user preference, the browser's `navigator.languages`, and the operating-system
 * locale reported by ICU — see `driveLocaleDetection.ts`.
 */
function resolveInitialLanguage({
  defaultLanguage,
  fallbackLanguage,
  preferenceStorage,
  storageKey,
  resolveHostLanguage,
}: ResolveLanguageResolutionOptions): LanguageResolution {
  const hostLocale = normalizeDriveLocale(resolveHostLanguage?.());
  if (hostLocale) {
    return { locale: hostLocale, source: 'host-runtime' };
  }

  const resolution = resolveDriveLocale({
    preference: readPreference(preferenceStorage, storageKey),
    appDefaultLocale: defaultLanguage,
    fallbackLocale: fallbackLanguage,
  });
  return { locale: resolution.locale, source: resolution.source };
}

interface LanguageProviderProps {
  children: React.ReactNode;
  defaultLanguage?: Language;
  fallbackLanguage?: Language;
  preferenceStorage?: PreferenceStorage;
  storageKey?: string;
  resolveHostLanguage?: () => string;
  subscribeHostLanguage?: (listener: (language: string) => void) => () => void;
}

interface LanguageProviderState {
  language: Language;
  /** Why `language` is active; surfaces a host override or a detected default. */
  languageSource: DriveLocaleSource;
  setLanguage: (lang: Language) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

export const LanguageProviderContext = createContext<LanguageProviderState | undefined>(undefined);

function readMessage(
  dictionary: unknown,
  key: string,
): string | undefined {
  let current: unknown = dictionary;
  for (const part of key.split('.')) {
    if (current == null || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === 'string' ? current : undefined;
}

function formatMessage(
  template: string,
  params?: Record<string, string | number>,
): string {
  if (!params) {
    return template;
  }
  return Object.entries(params).reduce(
    (result, [name, value]) => result.split(`{${name}}`).join(String(value)),
    template,
  );
}

export function LanguageProvider({
  children,
  defaultLanguage = 'en-US',
  fallbackLanguage = 'en-US',
  preferenceStorage,
  storageKey = 'sdkwork-ui-language',
  resolveHostLanguage,
  subscribeHostLanguage,
}: LanguageProviderProps) {
  const [resolution, setResolution] = useState<LanguageResolution>(() =>
    resolveInitialLanguage({
      defaultLanguage,
      fallbackLanguage,
      preferenceStorage,
      storageKey,
      resolveHostLanguage,
    }),
  );
  const { locale: language, source: languageSource } = resolution;

  // Screen readers, hyphenation, and `:lang()` styling follow the document root,
  // so it must agree with the catalog the shell renders.
  useEffect(() => {
    applyDriveDocumentLocale(language);
  }, [language]);

  useEffect(() => {
    if (!subscribeHostLanguage) {
      return undefined;
    }

    return subscribeHostLanguage((nextLanguage) => {
      const normalized = normalizeDriveLocale(nextLanguage);
      if (!normalized) {
        return;
      }
      setResolution((current) =>
        current.locale === normalized && current.source === 'host-runtime'
          ? current
          : { locale: normalized, source: 'host-runtime' },
      );
    });
  }, [subscribeHostLanguage]);

  // Without a host runtime, the shell owns detection and follows an operating
  // system or browser language change. An explicit user preference still wins
  // inside `resolveDriveLocale`, so a listener firing after a manual choice
  // cannot silently undo it.
  useEffect(() => {
    if (resolveHostLanguage || subscribeHostLanguage) {
      return undefined;
    }

    return subscribeDriveLanguageChange(() => {
      const next = resolveDriveLocale({
        preference: readPreference(preferenceStorage, storageKey),
        appDefaultLocale: defaultLanguage,
        fallbackLocale: fallbackLanguage,
      });
      setResolution((current) =>
        current.locale === next.locale && current.source === next.source
          ? current
          : { locale: next.locale, source: next.source },
      );
    });
  }, [
    defaultLanguage,
    fallbackLanguage,
    preferenceStorage,
    resolveHostLanguage,
    storageKey,
    subscribeHostLanguage,
  ]);

  const setLanguage = useCallback(
    (lang: Language) => {
      writePreference(preferenceStorage, storageKey, lang);
      setResolution({ locale: lang, source: 'user-preference' });
    },
    [preferenceStorage, storageKey],
  );

  const t = (key: string, params?: Record<string, string | number>): string => {
    const message =
      readMessage(languages[language], key) ??
      readMessage(languages['en-US'], key);
    if (message === undefined) {
      return key;
    }
    return formatMessage(message, params);
  };

  return (
    <LanguageProviderContext.Provider
      value={{ language, languageSource, setLanguage, t }}
    >
      {children}
    </LanguageProviderContext.Provider>
  );
}

export const useTranslation = () => {
  const context = useContext(LanguageProviderContext);
  if (!context) {
    throw new Error('useTranslation must be used within a LanguageProvider');
  }
  return context;
};
