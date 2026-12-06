import { useEffect, useState, type ReactNode } from 'react';
import { Folder, HardDrive, LoaderCircle, TriangleAlert, X } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';

interface ModalShellProps {
  title: string;
  description?: string;
  children: ReactNode;
  footer: ReactNode;
  busy?: boolean;
  onClose: () => void;
}

function SpaceBrowserModal({
  title,
  description,
  children,
  footer,
  busy = false,
  onClose,
}: ModalShellProps) {
  const { t } = useTranslation();

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        onClose();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [busy, onClose]);

  return (
    <div
      className="sdwb-dialog-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose();
        }
      }}
      role="presentation"
    >
      <div
        aria-describedby={description ? 'sdwb-action-dialog-description' : undefined}
        aria-labelledby="sdwb-action-dialog-title"
        aria-modal="true"
        className="sdwb-dialog sdwb-action-dialog"
        role="dialog"
      >
        <div className="sdwb-dialog__header">
          <div className="sdwb-dialog__copy">
            <h2 className="sdwb-dialog__title" id="sdwb-action-dialog-title">
              {title}
            </h2>
            {description ? (
              <p className="sdwb-dialog__subtitle" id="sdwb-action-dialog-description">
                {description}
              </p>
            ) : null}
          </div>
          <button
            aria-label={t('spaceBrowser.close')}
            className="sdwb-icon-button"
            disabled={busy}
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={16} />
          </button>
        </div>
        <div className="sdwb-action-dialog__body">{children}</div>
        <div className="sdwb-dialog__footer">{footer}</div>
      </div>
    </div>
  );
}

interface TextDialogProps {
  title: string;
  label: string;
  initialValue: string;
  placeholder?: string;
  confirmLabel: string;
  busy: boolean;
  error?: string;
  onConfirm: (value: string) => void;
  onClose: () => void;
}

export function SpaceBrowserTextDialog({
  title,
  label,
  initialValue,
  placeholder,
  confirmLabel,
  busy,
  error,
  onConfirm,
  onClose,
}: TextDialogProps) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initialValue);
  const trimmed = value.trim();

  const submit = () => {
    if (!trimmed || busy) {
      return;
    }
    onConfirm(trimmed);
  };

  return (
    <SpaceBrowserModal
      busy={busy}
      footer={(
        <>
          <button className="sdwb-button" disabled={busy} onClick={onClose} type="button">
            {t('spaceBrowser.cancelAction')}
          </button>
          <button
            className="sdwb-button sdwb-button--primary"
            disabled={busy || !trimmed}
            onClick={submit}
            type="button"
          >
            {busy ? t('spaceBrowser.working') : confirmLabel}
          </button>
        </>
      )}
      onClose={onClose}
      title={title}
    >
      <label className="sdwb-field">
        <span className="sdwb-field__label">{label}</span>
        <input
          autoFocus
          className="sdwb-field__input"
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              submit();
            }
          }}
          placeholder={placeholder}
          value={value}
        />
      </label>
      {error ? <p className="sdwb-form-error">{error}</p> : null}
    </SpaceBrowserModal>
  );
}

interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  busy: boolean;
  error?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export function SpaceBrowserConfirmDialog({
  title,
  description,
  confirmLabel,
  tone = 'primary',
  busy,
  error,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  return (
    <SpaceBrowserModal
      busy={busy}
      footer={(
        <>
          <button className="sdwb-button" disabled={busy} onClick={onClose} type="button">
            {t('spaceBrowser.cancelAction')}
          </button>
          <button
            className={`sdwb-button ${tone === 'danger' ? 'sdwb-button--danger' : 'sdwb-button--primary'}`}
            disabled={busy}
            onClick={onConfirm}
            type="button"
          >
            {busy ? t('spaceBrowser.working') : confirmLabel}
          </button>
        </>
      )}
      onClose={onClose}
      title={title}
    >
      <div className={`sdwb-confirm${tone === 'danger' ? ' is-danger' : ''}`}>
        <span className="sdwb-confirm__icon">
          <TriangleAlert aria-hidden="true" size={20} />
        </span>
        <p>{description}</p>
      </div>
      {error ? <p className="sdwb-form-error">{error}</p> : null}
    </SpaceBrowserModal>
  );
}

export interface SpaceBrowserFolderOption {
  id: string;
  name: string;
  path: string;
}

interface MoveDialogProps {
  loading: boolean;
  folders: SpaceBrowserFolderOption[];
  confirmLabel: string;
  busy: boolean;
  error?: string;
  onConfirm: (targetParentNodeId: string | undefined) => void;
  onClose: () => void;
}

export function SpaceBrowserMoveDialog({
  loading,
  folders,
  confirmLabel,
  busy,
  error,
  onConfirm,
  onClose,
}: MoveDialogProps) {
  const { t } = useTranslation();
  const [target, setTarget] = useState('');

  return (
    <SpaceBrowserModal
      busy={busy}
      footer={(
        <>
          <button className="sdwb-button" disabled={busy} onClick={onClose} type="button">
            {t('spaceBrowser.cancelAction')}
          </button>
          <button
            className="sdwb-button sdwb-button--primary"
            disabled={busy || loading}
            onClick={() => onConfirm(target || undefined)}
            type="button"
          >
            {busy ? t('spaceBrowser.working') : confirmLabel}
          </button>
        </>
      )}
      onClose={onClose}
      title={t('spaceBrowser.moveTitle')}
    >
      <div className="sdwb-field">
        <span className="sdwb-field__label">{t('spaceBrowser.moveTargetLabel')}</span>
        <div className="sdwb-folder-picker" role="radiogroup" aria-label={t('spaceBrowser.moveTargetLabel')}>
          <button
            aria-checked={target === ''}
            className={`sdwb-folder-option${target === '' ? ' is-active' : ''}`}
            onClick={() => setTarget('')}
            role="radio"
            type="button"
          >
            <HardDrive aria-hidden="true" size={15} />
            <span>{t('spaceBrowser.moveRootOption')}</span>
          </button>
          {loading ? (
            <div className="sdwb-folder-picker__state" role="status">
              <LoaderCircle aria-hidden="true" className="sdwb-spin" size={15} />
              {t('spaceBrowser.folderPickerLoading')}
            </div>
          ) : folders.length === 0 ? (
            <div className="sdwb-folder-picker__state">{t('spaceBrowser.moveNoFolders')}</div>
          ) : (
            folders.map((folder) => (
              <button
                aria-checked={target === folder.id}
                className={`sdwb-folder-option${target === folder.id ? ' is-active' : ''}`}
                key={folder.id}
                onClick={() => setTarget(folder.id)}
                role="radio"
                title={folder.path}
                type="button"
              >
                <Folder aria-hidden="true" className="sdwb-breadcrumb__folder" size={15} />
                <span className="sdwb-folder-option__path">{folder.path}</span>
              </button>
            ))
          )}
        </div>
      </div>
      {error ? <p className="sdwb-form-error">{error}</p> : null}
    </SpaceBrowserModal>
  );
}
