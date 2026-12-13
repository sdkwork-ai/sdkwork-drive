/* @vitest-environment jsdom */

import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  LanguageProvider,
  useTranslation,
} from '../src/components/LanguageProvider';
import type { PreferenceStorage } from '../src/components/preferenceStorage';

interface FakePreferenceStorage extends PreferenceStorage {
  values: Map<string, string>;
}

function createPreferenceStorage(
  initial: Record<string, string> = {},
): FakePreferenceStorage {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key),
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

function setBrowserLanguages(languages: readonly string[]): void {
  Object.defineProperty(window.navigator, 'language', {
    configurable: true,
    get: () => languages[0] ?? '',
  });
  Object.defineProperty(window.navigator, 'languages', {
    configurable: true,
    get: () => [...languages],
  });
}

function LanguageProbe() {
  const { language, languageSource, setLanguage, t } = useTranslation();
  return (
    <div>
      <span data-testid="language">{language}</span>
      <span data-testid="source">{languageSource}</span>
      <span data-testid="copy">{t('commons.selectLanguage')}</span>
      <button type="button" onClick={() => setLanguage('zh-CN')}>
        switch
      </button>
    </div>
  );
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window.navigator, 'language');
  Reflect.deleteProperty(window.navigator, 'languages');
  window.localStorage.clear();
  document.documentElement.lang = 'en';
  document.documentElement.dir = '';
});

describe('LanguageProvider adaptive detection', () => {
  it('selects the language the browser and operating system report', () => {
    setBrowserLanguages(['zh-TW', 'zh', 'en-US']);

    render(
      <LanguageProvider>
        <LanguageProbe />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('language').textContent).toBe('zh-CN');
    expect(screen.getByTestId('source').textContent).toBe('accept-language');
    expect(screen.getByTestId('copy').textContent).toBe('选择语言');
    expect(document.documentElement.lang).toBe('zh-CN');
  });

  it('keeps an explicit user preference instead of re-detecting the system language', () => {
    setBrowserLanguages(['zh-CN']);
    const preferenceStorage = createPreferenceStorage({ 'sdkwork-ui-language': 'en-US' });

    render(
      <LanguageProvider preferenceStorage={preferenceStorage}>
        <LanguageProbe />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('language').textContent).toBe('en-US');
    expect(screen.getByTestId('source').textContent).toBe('user-preference');
    expect(screen.getByTestId('copy').textContent).toBe('Select Language');
    expect(document.documentElement.lang).toBe('en-US');
  });

  it('persists a manual selection and applies it to the document', () => {
    setBrowserLanguages(['en-US']);
    const preferenceStorage = createPreferenceStorage();

    render(
      <LanguageProvider preferenceStorage={preferenceStorage}>
        <LanguageProbe />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByText('switch'));

    expect(preferenceStorage.values.get('sdkwork-ui-language')).toBe('zh-CN');
    expect(screen.getByTestId('language').textContent).toBe('zh-CN');
    expect(screen.getByTestId('source').textContent).toBe('user-preference');
    expect(document.documentElement.lang).toBe('zh-CN');
  });

  it('re-detects when the operating-system language changes under a running shell', () => {
    setBrowserLanguages(['en-US']);

    render(
      <LanguageProvider>
        <LanguageProbe />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('language').textContent).toBe('en-US');

    act(() => {
      setBrowserLanguages(['zh-CN']);
      window.dispatchEvent(new Event('languagechange'));
    });

    expect(screen.getByTestId('language').textContent).toBe('zh-CN');
    expect(document.documentElement.lang).toBe('zh-CN');
  });

  it('does not let a system language change override a saved preference', () => {
    setBrowserLanguages(['zh-CN']);
    const preferenceStorage = createPreferenceStorage({ 'sdkwork-ui-language': 'en-US' });

    render(
      <LanguageProvider preferenceStorage={preferenceStorage}>
        <LanguageProbe />
      </LanguageProvider>,
    );

    act(() => {
      setBrowserLanguages(['zh-CN']);
      window.dispatchEvent(new Event('languagechange'));
    });

    expect(screen.getByTestId('language').textContent).toBe('en-US');
    expect(screen.getByTestId('source').textContent).toBe('user-preference');
  });

  it('lets an embedding host runtime own the language and push changes', () => {
    setBrowserLanguages(['en-US']);
    let pushHostLanguage: ((language: string) => void) | undefined;

    render(
      <LanguageProvider
        resolveHostLanguage={() => 'zh-CN'}
        subscribeHostLanguage={(listener) => {
          pushHostLanguage = listener;
          return () => undefined;
        }}
      >
        <LanguageProbe />
      </LanguageProvider>,
    );

    expect(screen.getByTestId('language').textContent).toBe('zh-CN');
    expect(screen.getByTestId('source').textContent).toBe('host-runtime');

    act(() => {
      pushHostLanguage?.('en-US');
    });

    expect(screen.getByTestId('language').textContent).toBe('en-US');
    expect(screen.getByTestId('source').textContent).toBe('host-runtime');
  });
});
