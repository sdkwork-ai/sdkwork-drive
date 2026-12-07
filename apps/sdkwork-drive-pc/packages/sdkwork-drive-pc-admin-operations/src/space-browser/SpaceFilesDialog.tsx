import { useEffect, useMemo } from 'react';
import { HardDrive, X } from 'lucide-react';
import type { DriveFileService } from 'sdkwork-drive-pc-core';
import { SpaceFileBrowser } from './SpaceFileBrowser';
import { createSpaceNodePreviewPort } from './spaceNodePreviewResource';
import { useSpaceBrowserTranslation } from './useSpaceBrowserTranslation';
import type {
  SpaceBrowserActions,
  SpaceBrowserDataSource,
  SpaceBrowserSpace,
  SpaceBrowserUploader,
} from './types';
import './spaceBrowser.css';

export interface SpaceFilesDialogProps {
  space: SpaceBrowserSpace;
  dataSource: SpaceBrowserDataSource;
  uploader?: SpaceBrowserUploader;
  actions?: SpaceBrowserActions;
  currentUserId?: string;
  /** 用户态文件服务：空间文件的内容读取通道（缺省时只打开元数据弹窗）。 */
  previewFileService?: DriveFileService;
  onClose: () => void;
}

/**
 * Full-screen space file manager.
 *
 * The spaces list is a table of tens of rows; navigating away to a separate
 * route loses the operator's place and needs a browser back to return. Opening
 * the same `SpaceFileBrowser` in a full-viewport dialog keeps the list behind
 * it, so inspecting one space's files is a peek rather than a context switch.
 *
 * The dialog owns only the chrome (title bar, Escape, backdrop, scroll lock);
 * the browser inside is the same component the Files section renders.
 */
export function SpaceFilesDialog({
  space,
  dataSource,
  uploader,
  actions,
  currentUserId,
  previewFileService,
  onClose,
}: SpaceFilesDialogProps) {
  const { t } = useSpaceBrowserTranslation();
  const preview = useMemo(
    () => (previewFileService ? createSpaceNodePreviewPort({ fileService: previewFileService }) : undefined),
    [previewFileService],
  );

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      // 预览层叠在浏览器之上：Esc 应当先关预览，而不是连整个文件管理器一起关掉。
      if (event.key === 'Escape' && !document.querySelector('[data-space-preview-open]')) {
        onClose();
      }
    };
    document.addEventListener('keydown', handler);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div className="sdwb-modal" role="presentation">
      <div
        aria-label={t('spaceBrowser.filesDialogTitle')}
        aria-modal="true"
        className="sdwb-modal__panel"
        role="dialog"
      >
        <header className="sdwb-modal__bar">
          <span className="sdwb-modal__icon">
            <HardDrive aria-hidden="true" size={16} />
          </span>
          <div className="sdwb-modal__heading">
            <span className="sdwb-modal__title">{t('spaceBrowser.filesDialogTitle')}</span>
            <span className="sdwb-modal__subtitle" title={space.displayName || space.id}>
              {space.displayName || space.id}
            </span>
          </div>
          <button
            aria-label={t('spaceBrowser.close')}
            autoFocus
            className="sdwb-icon-button"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={16} />
          </button>
        </header>
        <div className="sdwb-modal__body">
          <SpaceFileBrowser
            actions={actions}
            className="h-full min-h-0"
            currentUserId={currentUserId}
            dataSource={dataSource}
            preview={preview}
            space={space}
            uploader={uploader}
          />
        </div>
      </div>
    </div>
  );
}
