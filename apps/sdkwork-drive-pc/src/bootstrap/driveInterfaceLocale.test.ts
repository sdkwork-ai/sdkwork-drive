/* @vitest-environment jsdom */

import { afterEach, describe, expect, it } from 'vitest';
import {
  applyDriveInterfaceLocale,
  resolveDriveInterfaceLocale,
} from './driveInterfaceLocale';
import { resolveDriveBootstrapMessages } from './resolveDriveBootstrapMessages';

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

afterEach(() => {
  Reflect.deleteProperty(window.navigator, 'language');
  Reflect.deleteProperty(window.navigator, 'languages');
  window.localStorage.clear();
  document.documentElement.lang = 'en';
  document.documentElement.dir = '';
});

describe('resolveDriveInterfaceLocale', () => {
  it('resolves the language from the browser and operating-system list', () => {
    setBrowserLanguages(['zh-HK', 'en-US']);

    const resolution = resolveDriveInterfaceLocale();

    expect(resolution.locale).toBe('zh-CN');
    expect(resolution.source).toBe('accept-language');
  });

  it('prefers the saved interface language over the system language', () => {
    setBrowserLanguages(['zh-CN']);
    window.localStorage.setItem('sdkwork-ui-language', 'en-US');

    expect(resolveDriveInterfaceLocale().locale).toBe('en-US');
  });

  it('applies the resolved language to the document root', () => {
    setBrowserLanguages(['zh-CN']);

    applyDriveInterfaceLocale();

    expect(document.documentElement.lang).toBe('zh-CN');
    expect(document.documentElement.dir).toBe('ltr');
  });
});

describe('resolveDriveBootstrapMessages', () => {
  it('renders the failure shell in the detected system language', () => {
    setBrowserLanguages(['zh-TW']);

    expect(resolveDriveBootstrapMessages().bootstrapFailedTitle).toBe('Drive 启动失败');
  });

  it('honors the saved preference when the system language differs', () => {
    setBrowserLanguages(['zh-CN']);
    window.localStorage.setItem('sdkwork-ui-language', 'en-US');

    expect(resolveDriveBootstrapMessages().bootstrapFailedTitle).toBe('Drive failed to start');
  });
});
