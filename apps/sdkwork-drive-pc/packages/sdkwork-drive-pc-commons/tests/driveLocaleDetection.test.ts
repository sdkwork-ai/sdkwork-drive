/* @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DRIVE_DEFAULT_LOCALE,
  applyDriveDocumentLocale,
  normalizeDriveLocale,
  readDriveLocaleSignals,
  resolveDriveDocumentDirection,
  resolveDriveLocale,
  subscribeDriveLanguageChange,
  type DriveLocaleSignals,
} from '../src/locale/driveLocaleDetection';

function signals(
  browserLanguages: readonly string[],
  osLocale?: string,
): DriveLocaleSignals {
  return { browserLanguages, osLocale, platform: 'windows' };
}

afterEach(() => {
  document.documentElement.lang = 'en';
  document.documentElement.dir = '';
});

describe('normalizeDriveLocale', () => {
  it('maps every shipped English and Chinese variant onto its catalog', () => {
    for (const [input, expected] of [
      ['en', 'en-US'],
      ['EN_us', 'en-US'],
      ['en-GB', 'en-US'],
      ['en-Latn-AU', 'en-US'],
      ['zh', 'zh-CN'],
      ['zh_CN', 'zh-CN'],
      ['zh-Hans-CN', 'zh-CN'],
      ['zh-SG', 'zh-CN'],
      ['zh-Hant', 'zh-CN'],
      ['zh-TW', 'zh-CN'],
      ['zh-HK', 'zh-CN'],
      ['zh-MO', 'zh-CN'],
    ] as const) {
      expect(normalizeDriveLocale(input), input).toBe(expected);
    }
  });

  it('accepts Accept-Language lists and quality values', () => {
    expect(normalizeDriveLocale('zh-CN,zh;q=0.9,en;q=0.8')).toBe('zh-CN');
    expect(normalizeDriveLocale(' en-GB ; q=0.7 ')).toBe('en-US');
    expect(normalizeDriveLocale('zh-TW;q=0.9')).toBe('zh-CN');
  });

  it('rejects tags without a shipped catalog instead of guessing', () => {
    for (const input of [
      '',
      '   ',
      'fr-FR',
      'de-DE',
      'ja-JP',
      '*',
      'not a locale',
      null,
      undefined,
    ]) {
      expect(normalizeDriveLocale(input), String(input)).toBeUndefined();
    }
  });
});

describe('resolveDriveLocale', () => {
  it('prefers the explicit user preference over every other signal', () => {
    const resolution = resolveDriveLocale({
      preference: 'en-US',
      hostLocale: 'zh-CN',
      appDefaultLocale: 'zh-CN',
      signals: signals(['zh-CN'], 'zh-CN'),
    });

    expect(resolution.locale).toBe('en-US');
    expect(resolution.source).toBe('user-preference');
  });

  it('prefers the trusted host runtime over browser detection', () => {
    const resolution = resolveDriveLocale({
      hostLocale: 'zh-CN',
      appDefaultLocale: 'en-US',
      signals: signals(['en-US'], 'en-US'),
    });

    expect(resolution.locale).toBe('zh-CN');
    expect(resolution.source).toBe('host-runtime');
  });

  it('walks the browser language list in order and skips unsupported entries', () => {
    const resolution = resolveDriveLocale({
      appDefaultLocale: 'en-US',
      signals: signals(['fr-FR', 'zh-HK', 'en-US']),
    });

    expect(resolution.locale).toBe('zh-CN');
    expect(resolution.source).toBe('accept-language');
    expect(resolution.candidates).toEqual(['fr-FR', 'zh-HK', 'en-US']);
  });

  it('falls back to the operating-system locale when the browser list has no usable tag', () => {
    const resolution = resolveDriveLocale({
      appDefaultLocale: 'en-US',
      signals: signals(['fr-FR'], 'zh-CN'),
    });

    expect(resolution.locale).toBe('zh-CN');
    expect(resolution.source).toBe('system-default');
  });

  it('uses the application default when nothing matches', () => {
    const resolution = resolveDriveLocale({
      appDefaultLocale: 'zh-CN',
      fallbackLocale: 'en-US',
      signals: signals(['fr-FR'], 'de-DE'),
    });

    expect(resolution.locale).toBe('zh-CN');
    expect(resolution.source).toBe('app-default');
  });

  it('uses the explicit fallback as the last resort', () => {
    const resolution = resolveDriveLocale({
      appDefaultLocale: 'fr-FR',
      fallbackLocale: 'en-US',
      signals: signals([], undefined),
    });

    expect(resolution.locale).toBe(DRIVE_DEFAULT_LOCALE);
    expect(resolution.source).toBe('app-default');
  });
});

describe('readDriveLocaleSignals', () => {
  it('collects the ordered browser languages and the legacy alias once', () => {
    const signals = readDriveLocaleSignals({
      navigator: {
        language: 'en-US',
        languages: ['zh-TW', 'zh', 'en-US'],
        userLanguage: 'zh-TW',
      },
    });

    expect(signals.browserLanguages).toEqual(['zh-TW', 'zh', 'en-US']);
  });

  it('detects the host platform family from user-agent hints', () => {
    expect(
      readDriveLocaleSignals({ navigator: { userAgentData: { platform: 'Windows' } } }).platform,
    ).toBe('windows');
    expect(
      readDriveLocaleSignals({ navigator: { platform: 'MacIntel' } }).platform,
    ).toBe('macos');
    expect(
      readDriveLocaleSignals({
        navigator: {
          platform: 'Linux x86_64',
          userAgent: 'Mozilla/5.0 (X11; Linux x86_64)',
        },
      }).platform,
    ).toBe('linux');
    expect(
      readDriveLocaleSignals({
        navigator: {
          platform: 'Linux armv8l',
          userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)',
        },
      }).platform,
    ).toBe('android');
    expect(
      readDriveLocaleSignals({
        navigator: {
          platform: 'MacIntel',
          userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
        },
      }).platform,
    ).toBe('ios');
    expect(readDriveLocaleSignals({ navigator: {} }).platform).toBe('unknown');
  });
});

describe('applyDriveDocumentLocale', () => {
  it('writes the effective locale and text direction to the document root', () => {
    expect(applyDriveDocumentLocale('zh-TW')).toBe('zh-CN');
    expect(document.documentElement.lang).toBe('zh-CN');
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('treats right-to-left languages as rtl even before a catalog ships', () => {
    expect(resolveDriveDocumentDirection('ar-EG')).toBe('rtl');
    expect(resolveDriveDocumentDirection('en-US')).toBe('ltr');
    expect(resolveDriveDocumentDirection('')).toBe('ltr');
  });

  it('normalizes an unusable locale to the application default', () => {
    expect(applyDriveDocumentLocale('fr-FR')).toBe(DRIVE_DEFAULT_LOCALE);
    expect(document.documentElement.lang).toBe(DRIVE_DEFAULT_LOCALE);
  });
});

describe('subscribeDriveLanguageChange', () => {
  it('notifies and unsubscribes on the renderer languagechange event', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeDriveLanguageChange(listener);

    window.dispatchEvent(new Event('languagechange'));
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    window.dispatchEvent(new Event('languagechange'));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
