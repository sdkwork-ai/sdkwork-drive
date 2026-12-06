import { useEffect } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import {
  formatSpaceBrowserBytes,
  formatSpaceBrowserInstant,
  resolveSpaceBrowserTypeLabel,
} from './spaceBrowserFormat';
import { SpaceBrowserNodeIcon } from './SpaceBrowserNodeIcon';
import type { SpaceBrowserNode, SpaceBrowserSpace } from './types';

interface SpaceNodeDetailDialogProps {
  node: SpaceBrowserNode;
  space: SpaceBrowserSpace;
  language: string;
  onClose: () => void;
}

/**
 * Read-only metadata dialog for one node.
 *
 * The dialog reports the governance projection only: identifiers, logical path,
 * ownership, lifecycle, and timestamps. Object keys and provider coordinates
 * never reach the admin plane, so they cannot appear here either.
 */
export function SpaceNodeDetailDialog({
  node,
  space,
  language,
  onClose,
}: SpaceNodeDetailDialogProps) {
  const { t } = useTranslation();

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const typeLabel = resolveSpaceBrowserTypeLabel(node, t);
  const rows: ReadonlyArray<{ label: string; value: string }> = [
    { label: t('spaceBrowser.fieldId'), value: node.id },
    { label: t('spaceBrowser.fieldPath'), value: node.filePath || '—' },
    { label: t('spaceBrowser.fieldSpace'), value: `${space.displayName || node.spaceName} (${node.spaceId})` },
    { label: t('spaceBrowser.fieldNodeType'), value: t(`nodeType.${node.nodeType}`) },
    { label: t('spaceBrowser.fieldContentType'), value: node.contentType ?? '—' },
    { label: t('spaceBrowser.fieldType'), value: typeLabel },
    {
      label: t('spaceBrowser.fieldSize'),
      value: node.nodeType === 'folder' ? '—' : formatSpaceBrowserBytes(node.contentLength),
    },
    {
      label: t('spaceBrowser.fieldOwner'),
      value: `${t(`ownerType.${node.ownerSubjectType}`)} · ${node.ownerSubjectId}`,
    },
    { label: t('spaceBrowser.fieldLifecycle'), value: t(`fileStatus.${node.lifecycleStatus}`) },
    { label: t('spaceBrowser.fieldVersion'), value: node.version },
    { label: t('spaceBrowser.fieldCreatedBy'), value: node.createdBy },
    { label: t('spaceBrowser.fieldUpdatedBy'), value: node.updatedBy },
    { label: t('spaceBrowser.fieldCreatedAt'), value: formatSpaceBrowserInstant(node.createdAt, language) },
    { label: t('spaceBrowser.fieldUpdatedAt'), value: formatSpaceBrowserInstant(node.updatedAt, language) },
  ];

  return (
    <div
      className="sdwb-dialog-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="presentation"
    >
      <div
        aria-labelledby="sdwb-node-detail-title"
        aria-modal="true"
        className="sdwb-dialog"
        role="dialog"
      >
        <div className="sdwb-dialog__header">
          <div className="sdwb-dialog__heading">
            <span className={`sdwb-dialog__glyph${node.nodeType === 'folder' ? ' is-folder' : ''}`}>
              <SpaceBrowserNodeIcon node={node} size={20} />
            </span>
            <div className="sdwb-dialog__copy">
              <h2 className="sdwb-dialog__title" id="sdwb-node-detail-title">
                {t('spaceBrowser.detailTitle')}
              </h2>
              <p className="sdwb-dialog__subtitle" title={node.nodeName}>
                {node.nodeName}
              </p>
            </div>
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
        </div>
        <dl className="sdwb-dialog__body">
          {rows.map((row) => (
            <div className="sdwb-dialog__row" key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
        <div className="sdwb-dialog__footer">
          <button className="sdwb-button" onClick={onClose} type="button">
            {t('spaceBrowser.close')}
          </button>
        </div>
      </div>
    </div>
  );
}
