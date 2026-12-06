import {
  AlignLeft,
  Archive,
  Cloud,
  File as FileIcon,
  FileText,
  Folder,
  HardDrive,
  Image as ImageIcon,
  Music,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Video,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import type { SpaceBrowserCategory, SpaceBrowserSpace } from './types';

type CategoryItem = {
  id: SpaceBrowserCategory;
  labelKey: string;
  icon: LucideIcon;
};

const PRIMARY_CATEGORIES: readonly CategoryItem[] = [
  { id: 'all', labelKey: 'spaceBrowser.categoryAll', icon: Cloud },
  { id: 'folder', labelKey: 'spaceBrowser.categoryFolder', icon: Folder },
  { id: 'trash', labelKey: 'spaceBrowser.categoryTrash', icon: Trash2 },
];

const CONTENT_CATEGORIES: readonly CategoryItem[] = [
  { id: 'image', labelKey: 'spaceBrowser.categoryImage', icon: ImageIcon },
  { id: 'video', labelKey: 'spaceBrowser.categoryVideo', icon: Video },
  { id: 'audio', labelKey: 'spaceBrowser.categoryAudio', icon: Music },
  { id: 'text', labelKey: 'spaceBrowser.categoryText', icon: AlignLeft },
  { id: 'document', labelKey: 'spaceBrowser.categoryDocument', icon: FileText },
  { id: 'archive', labelKey: 'spaceBrowser.categoryArchive', icon: Archive },
  { id: 'binary', labelKey: 'spaceBrowser.categoryBinary', icon: FileIcon },
];

interface SpaceBrowserSidebarProps {
  space: SpaceBrowserSpace;
  category: SpaceBrowserCategory | null;
  onCategoryChange: (category: SpaceBrowserCategory) => void;
  canUpload: boolean;
}

/**
 * Space-scoped navigation rail.
 *
 * The drive workspace sidebar switches between user sections (my drive, recent,
 * trash); an admin surface has no such sections, so the same rail lists the
 * content categories an operator filters a single space by. It never renders a
 * space switcher: the host owns which space is open.
 */
export function SpaceBrowserSidebar({
  space,
  category,
  onCategoryChange,
  canUpload,
}: SpaceBrowserSidebarProps) {
  const { t } = useTranslation();

  const renderCategory = (item: CategoryItem) => {
    const Icon = item.icon;
    const active = category === item.id;
    return (
      <button
        aria-current={active ? 'page' : undefined}
        className={`sdwb-nav-item${active ? ' is-active' : ''}`}
        key={item.id}
        onClick={() => onCategoryChange(item.id)}
        type="button"
      >
        <span className="sdwb-nav-item__icon">
          <Icon aria-hidden="true" size={17} />
        </span>
        <span className="sdwb-nav-item__label">{t(item.labelKey)}</span>
      </button>
    );
  };

  return (
    <aside aria-label={t('spaceBrowser.sidebarLabel')} className="sdwb-sidebar">
      <div className="sdwb-sidebar__space">
        <div className="sdwb-sidebar__space-icon">
          <HardDrive aria-hidden="true" size={18} />
        </div>
        <div className="sdwb-sidebar__space-copy">
          <div className="sdwb-sidebar__space-name" title={space.displayName || space.id}>
            {space.displayName || space.id}
          </div>
          <div className="sdwb-sidebar__space-type">
            {space.spaceType ? t(`spaceType.${space.spaceType}`) : t('spaceBrowser.unknownSpaceType')}
          </div>
        </div>
      </div>

      <div className="sdwb-sidebar__scroll">
        <div className="sdwb-sidebar__section-label">{t('spaceBrowser.browseSection')}</div>
        <div className="sdwb-sidebar__group">{PRIMARY_CATEGORIES.map(renderCategory)}</div>

        <div className="sdwb-sidebar__divider" />

        <div className="sdwb-sidebar__section-label">{t('spaceBrowser.contentTypeSection')}</div>
        <div className="sdwb-sidebar__group">{CONTENT_CATEGORIES.map(renderCategory)}</div>
      </div>

      <div className="sdwb-sidebar__footer">
        {space.ownerSubjectType && space.ownerSubjectId ? (
          <div className="sdwb-sidebar__owner">
            <span className="sdwb-sidebar__meta-label">{t('spaceBrowser.ownerLabel')}</span>
            <span className="sdwb-sidebar__owner-value" title={space.ownerSubjectId}>
              {t(`ownerType.${space.ownerSubjectType}`)} · {space.ownerSubjectId}
            </span>
          </div>
        ) : null}
        <div className="sdwb-sidebar__meta-label">{t('spaceBrowser.spaceIdLabel')}</div>
        <code className="sdwb-sidebar__space-id" title={space.id}>
          {space.id}
        </code>
        <div className="sdwb-sidebar__readonly">
          {canUpload ? (
            <UploadCloud aria-hidden="true" size={13} />
          ) : (
            <ShieldCheck aria-hidden="true" size={13} />
          )}
          {canUpload ? t('spaceBrowser.uploadEnabledBadge') : t('spaceBrowser.readOnlyBadge')}
        </div>
      </div>
    </aside>
  );
}
