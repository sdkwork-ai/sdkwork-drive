import enUS from '../../packages/sdkwork-drive-pc-commons/src/i18n/en-US/drive/commons/settings';
import zhCN from '../../packages/sdkwork-drive-pc-commons/src/i18n/zh-CN/drive/commons/settings';
import { resolveDriveInterfaceLocale } from './driveInterfaceLocale';

export type DriveBootstrapMessages = {
  bootstrapFailedTitle: string;
  bootstrapFailedDesc: string;
  bootstrapReload: string;
};

export function resolveDriveBootstrapMessages(): DriveBootstrapMessages {
  // The failure shell must speak the language the app just tried to open, so it
  // shares the renderer's detection chain instead of reading one signal itself.
  const locale = resolveDriveInterfaceLocale().locale === 'zh-CN' ? zhCN : enUS;
  return {
    bootstrapFailedTitle: locale.bootstrapFailedTitle,
    bootstrapFailedDesc: locale.bootstrapFailedDesc,
    bootstrapReload: locale.bootstrapReload,
  };
}
