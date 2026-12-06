import { useState, type KeyboardEvent, type MouseEvent } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import {
  formatSpaceBrowserBytes,
  formatSpaceBrowserInstant,
  resolveSpaceBrowserTypeLabel,
} from './spaceBrowserFormat';
import { SpaceBrowserActionMenu, type SpaceBrowserActionItem } from './SpaceBrowserActionMenu';
import { SpaceBrowserNodeIcon } from './SpaceBrowserNodeIcon';
import type { SpaceBrowserNode } from './types';

interface SpaceBrowserItemProps {
  node: SpaceBrowserNode;
  language: string;
  selectable: boolean;
  isSelected: boolean;
  actionItems: SpaceBrowserActionItem[];
  onActivate: (node: SpaceBrowserNode) => void;
  onToggleSelect: (nodeId: string, selected: boolean) => void;
}

function activateFromKeyboard(
  event: KeyboardEvent<HTMLElement>,
  activate: () => void,
) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    activate();
  }
}

function stop(event: MouseEvent<HTMLElement>) {
  event.stopPropagation();
}

/**
 * One list row.
 *
 * A folder row is the primary navigation affordance: clicking (or Enter/Space)
 * enters it. A file row opens its metadata. The trailing menu carries every
 * mutation the host exposes for this node (details, download, rename, move,
 * trash/restore, permanent delete).
 */
export function SpaceBrowserRow({
  node,
  language,
  selectable,
  isSelected,
  actionItems,
  onActivate,
  onToggleSelect,
}: SpaceBrowserItemProps) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const isFolder = node.nodeType === 'folder';
  const typeLabel = resolveSpaceBrowserTypeLabel(node, t);
  const activate = () => onActivate(node);

  return (
    <div
      aria-label={`${node.nodeName} (${typeLabel})`}
      aria-selected={isSelected}
      className={`sdwb-row${isFolder ? ' is-folder' : ''}${isSelected ? ' is-selected' : ''}${
        selectable ? ' has-selection' : ''
      }`}
      onClick={activate}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) {
          return;
        }
        activateFromKeyboard(event, activate);
      }}
      role="row"
      tabIndex={0}
    >
      {selectable ? (
        <div className="sdwb-row__select" role="cell">
          <input
            aria-label={t('spaceBrowser.selectItem', { name: node.nodeName })}
            checked={isSelected}
            onChange={(event) => onToggleSelect(node.id, event.target.checked)}
            onClick={stop}
            type="checkbox"
          />
        </div>
      ) : null}

      <div className="sdwb-row__name" role="cell">
        <span className="sdwb-row__icon">
          <SpaceBrowserNodeIcon node={node} />
        </span>
        <span className="sdwb-row__name-copy">
          <span className="sdwb-row__title" title={node.nodeName}>
            {node.nodeName}
          </span>
          {node.filePath && node.filePath !== node.nodeName ? (
            <span className="sdwb-row__path" title={node.filePath}>
              {node.filePath}
            </span>
          ) : null}
        </span>
      </div>
      <div className="sdwb-row__type" role="cell">
        {typeLabel}
      </div>
      <div className="sdwb-row__size" role="cell">
        {isFolder ? '—' : formatSpaceBrowserBytes(node.contentLength)}
      </div>
      <div className="sdwb-row__owner sdwb-col-owner" role="cell">
        <span className="sdwb-row__owner-type">{t(`ownerType.${node.ownerSubjectType}`)}</span>
        <span className="sdwb-row__owner-id" title={node.ownerSubjectId}>
          {node.ownerSubjectId}
        </span>
      </div>
      <div className="sdwb-row__modified sdwb-col-modified" role="cell">
        <time dateTime={node.updatedAt}>{formatSpaceBrowserInstant(node.updatedAt, language)}</time>
      </div>
      <div className="sdwb-row__actions" role="cell">
        <button
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label={t('spaceBrowser.actionsMenu')}
          className="sdwb-row-action"
          onClick={(event) => {
            stop(event);
            setMenuOpen((current) => !current);
          }}
          title={t('spaceBrowser.actionsMenu')}
          type="button"
        >
          <MoreHorizontal aria-hidden="true" size={16} />
        </button>
        {menuOpen ? (
          <SpaceBrowserActionMenu
            items={actionItems}
            label={t('spaceBrowser.actionsMenu')}
            onClose={() => setMenuOpen(false)}
          />
        ) : null}
      </div>
    </div>
  );
}

/** One grid card; same selection and action menu semantics as the list row. */
export function SpaceBrowserCard({
  node,
  language,
  selectable,
  isSelected,
  actionItems,
  onActivate,
  onToggleSelect,
}: SpaceBrowserItemProps) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const isFolder = node.nodeType === 'folder';
  const typeLabel = resolveSpaceBrowserTypeLabel(node, t);

  return (
    <div
      className={`sdwb-card${isFolder ? ' is-folder' : ''}${isSelected ? ' is-selected' : ''}`}
      role="listitem"
    >
      {selectable ? (
        <input
          aria-label={t('spaceBrowser.selectItem', { name: node.nodeName })}
          checked={isSelected}
          className="sdwb-card__select"
          onChange={(event) => onToggleSelect(node.id, event.target.checked)}
          type="checkbox"
        />
      ) : null}
      <button
        aria-label={`${node.nodeName} (${typeLabel})`}
        className="sdwb-card__open"
        onClick={() => onActivate(node)}
        type="button"
      >
        <span className={`sdwb-card__icon${isFolder ? ' is-folder' : ''}`}>
          <SpaceBrowserNodeIcon node={node} size={24} />
        </span>
        <span className="sdwb-card__name" title={node.nodeName}>
          {node.nodeName}
        </span>
        <span className="sdwb-card__meta">
          {typeLabel}
          {isFolder ? '' : ` · ${formatSpaceBrowserBytes(node.contentLength)}`}
        </span>
        <span className="sdwb-card__timestamp">
          {formatSpaceBrowserInstant(node.updatedAt, language)}
        </span>
      </button>
      <div className="sdwb-card__menu">
        <button
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label={t('spaceBrowser.actionsMenu')}
          className="sdwb-card__menu-button"
          onClick={() => setMenuOpen((current) => !current)}
          title={t('spaceBrowser.actionsMenu')}
          type="button"
        >
          <MoreHorizontal aria-hidden="true" size={15} />
        </button>
        {menuOpen ? (
          <SpaceBrowserActionMenu
            items={actionItems}
            label={t('spaceBrowser.actionsMenu')}
            onClose={() => setMenuOpen(false)}
          />
        ) : null}
      </div>
    </div>
  );
}
