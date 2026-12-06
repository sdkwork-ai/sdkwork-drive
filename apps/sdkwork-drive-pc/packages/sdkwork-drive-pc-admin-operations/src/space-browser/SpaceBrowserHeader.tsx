import {
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Folder,
  Grid,
  HardDrive,
  LayoutList,
  MapPin,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { SpaceBrowserFilterBar, type SpaceBrowserFilterPanelId } from './SpaceBrowserFilterBar';
import type { SpaceFileFilter } from './spaceBrowserFilter';
import { useSpaceBrowserTranslation } from './useSpaceBrowserTranslation';
import type {
  SpaceBrowserCrumb,
  SpaceBrowserSortField,
  SpaceBrowserSortOrder,
  SpaceBrowserSpace,
  SpaceBrowserViewMode,
} from './types';

interface SpaceBrowserHeaderProps {
  space: SpaceBrowserSpace;
  trail: SpaceBrowserCrumb[];
  keyword: string;
  searching: boolean;
  onKeywordChange: (value: string) => void;
  onNavigateRoot: () => void;
  onNavigateCrumb: (index: number) => void;
  itemCount: number | null;
  sortBy: SpaceBrowserSortField;
  sortOrder: SpaceBrowserSortOrder;
  onSortChange: (field: SpaceBrowserSortField, order: SpaceBrowserSortOrder) => void;
  viewMode: SpaceBrowserViewMode;
  onViewModeChange: (mode: SpaceBrowserViewMode) => void;
  onRefresh: () => void;
  refreshing: boolean;
  canUpload: boolean;
  uploading: boolean;
  onUpload: () => void;
  canCreateFolder: boolean;
  creatingFolder: boolean;
  onCreateFolder: () => void;
  trashMode: boolean;
  filter: SpaceFileFilter;
  onFilterChange: (filter: SpaceFileFilter) => void;
  currentUserId?: string;
  openFilterPanel: SpaceBrowserFilterPanelId | null;
  onOpenFilterPanelChange: (panel: SpaceBrowserFilterPanelId | null) => void;
  hasMoreItems?: boolean;
}

const SORT_OPTIONS: ReadonlyArray<{
  field: SpaceBrowserSortField;
  order: SpaceBrowserSortOrder;
  labelKey: string;
}> = [
  { field: 'name', order: 'asc', labelKey: 'spaceBrowser.sortNameAsc' },
  { field: 'name', order: 'desc', labelKey: 'spaceBrowser.sortNameDesc' },
  { field: 'modified', order: 'desc', labelKey: 'spaceBrowser.sortModifiedDesc' },
  { field: 'modified', order: 'asc', labelKey: 'spaceBrowser.sortModifiedAsc' },
  { field: 'size', order: 'desc', labelKey: 'spaceBrowser.sortSizeDesc' },
  { field: 'size', order: 'asc', labelKey: 'spaceBrowser.sortSizeAsc' },
  { field: 'type', order: 'asc', labelKey: 'spaceBrowser.sortTypeAsc' },
  { field: 'type', order: 'desc', labelKey: 'spaceBrowser.sortTypeDesc' },
  { field: 'owner', order: 'asc', labelKey: 'spaceBrowser.sortOwnerAsc' },
  { field: 'owner', order: 'desc', labelKey: 'spaceBrowser.sortOwnerDesc' },
];

/**
 * Command bar + location row of the space browser.
 *
 * Mirrors the drive file browser header (search, breadcrumb, item count, sort,
 * view switch) minus the write operations an admin governance surface must not
 * offer. The search input is controlled and debounced by the parent.
 */
export function SpaceBrowserHeader({
  space,
  trail,
  keyword,
  searching,
  onKeywordChange,
  onNavigateRoot,
  onNavigateCrumb,
  itemCount,
  sortBy,
  sortOrder,
  onSortChange,
  viewMode,
  onViewModeChange,
  onRefresh,
  refreshing,
  canUpload,
  uploading,
  onUpload,
  canCreateFolder,
  creatingFolder,
  onCreateFolder,
  trashMode,
  filter,
  onFilterChange,
  currentUserId,
  openFilterPanel,
  onOpenFilterPanelChange,
  hasMoreItems = false,
}: SpaceBrowserHeaderProps) {
  const { t, tf } = useSpaceBrowserTranslation();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchPlaceholder = `${tf('searchPlaceholder')} ${space.displayName || space.id}...`;
  const trimmedKeyword = keyword.trim();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target) {
        const tagName = target.tagName;
        if (
          tagName === 'INPUT'
          || tagName === 'TEXTAREA'
          || tagName === 'SELECT'
          || target.isContentEditable
        ) {
          return;
        }
      }
      event.preventDefault();
      onOpenFilterPanelChange(null);
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onOpenFilterPanelChange]);

  return (
    <header className="sdwb-header">
      <div className="sdwb-header__command">
        <div className="sdwb-header__search-bar">
          <SpaceBrowserFilterBar
            currentUserId={currentUserId}
            filter={filter}
            onFilterChange={onFilterChange}
            onOpenPanelChange={onOpenFilterPanelChange}
            openPanel={openFilterPanel}
          />
          <div className="sdwb-search">
            <Search aria-hidden="true" className="sdwb-search__icon" size={16} />
            <input
              aria-label={searchPlaceholder}
              className="sdwb-search__input"
              onChange={(event) => onKeywordChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && keyword) {
                  event.preventDefault();
                  onKeywordChange('');
                }
              }}
              placeholder={searchPlaceholder}
              ref={searchInputRef}
              type="search"
              value={keyword}
            />
            {keyword ? (
              <button
                aria-label={tf('clearSearch')}
                className="sdwb-search__clear"
                onClick={() => onKeywordChange('')}
                type="button"
              >
                <X aria-hidden="true" size={14} />
              </button>
            ) : null}
          </div>
        </div>

        {trashMode ? (
          <span className="sdwb-scope-chip sdwb-scope-chip--trash">
            {t('spaceBrowser.trashChip')}
          </span>
        ) : null}

        <div className="sdwb-header__actions">
          {canCreateFolder ? (
            <button
              className="sdwb-button sdwb-create-button"
              disabled={creatingFolder}
              onClick={onCreateFolder}
              title={t('spaceBrowser.createFolderAction')}
              type="button"
            >
              <FolderPlus aria-hidden="true" size={15} />
              <span className="sdwb-create-button__label">
                {t('spaceBrowser.createFolderAction')}
              </span>
            </button>
          ) : null}
          {canUpload ? (
            <button
              className="sdwb-button sdwb-button--primary sdwb-upload-button"
              disabled={uploading}
              onClick={onUpload}
              title={t('spaceBrowser.uploadAction')}
              type="button"
            >
              <Upload aria-hidden="true" size={15} />
              <span className="sdwb-upload-button__label">
                {uploading ? t('spaceBrowser.uploadingAction') : t('spaceBrowser.uploadAction')}
              </span>
            </button>
          ) : null}
          <button
            aria-label={t('spaceBrowser.refresh')}
            className="sdwb-icon-button"
            disabled={refreshing}
            onClick={onRefresh}
            title={t('spaceBrowser.refresh')}
            type="button"
          >
            <RefreshCw
              aria-hidden="true"
              className={refreshing ? 'sdwb-spin' : undefined}
              size={16}
            />
          </button>
        </div>
      </div>

      <div className="sdwb-header__location">
        <div className="sdwb-path">
          {searching ? (
            <div className="sdwb-location-search">
              <Search aria-hidden="true" size={12} strokeWidth={2.4} />
              <span>{tf('searchResultsFor', { query: trimmedKeyword })}</span>
            </div>
          ) : (
            <>
              <span className="sdwb-location-label">
                <MapPin aria-hidden="true" size={11} strokeWidth={2.5} />
                {t('spaceBrowser.currentLocation')}
              </span>
              <nav aria-label={t('spaceBrowser.breadcrumbLabel')} className="sdwb-breadcrumb">
                <button
                  className={`sdwb-breadcrumb__link${trail.length === 0 ? ' is-current' : ''}`}
                  onClick={onNavigateRoot}
                  type="button"
                >
                  <HardDrive aria-hidden="true" size={14} />
                  <span>{space.displayName || space.id}</span>
                </button>
                {trail.map((crumb, index) => {
                  const isLast = index === trail.length - 1;
                  return (
                    <span className="sdwb-breadcrumb__segment" key={crumb.id}>
                      <ChevronRight aria-hidden="true" className="sdwb-breadcrumb__sep" size={14} />
                      <button
                        aria-current={isLast ? 'location' : undefined}
                        className={`sdwb-breadcrumb__link${isLast ? ' is-current' : ''}`}
                        disabled={isLast}
                        onClick={() => onNavigateCrumb(index)}
                        type="button"
                      >
                        <Folder aria-hidden="true" className="sdwb-breadcrumb__folder" size={13} />
                        <span className="sdwb-breadcrumb__name">{crumb.name}</span>
                      </button>
                    </span>
                  );
                })}
              </nav>
            </>
          )}
        </div>

        <div className="sdwb-header__meta">
          {itemCount !== null ? (
            <span className="sdwb-count">
              {t('spaceBrowser.itemCount', {
                count: `${itemCount}${hasMoreItems ? '+' : ''}`,
              })}
            </span>
          ) : null}

          <div className="sdwb-toolbar">
            <span className="sdwb-sort">
              <select
                aria-label={t('spaceBrowser.sortBy')}
                className="sdwb-sort-select"
                onChange={(event) => {
                  const selected = SORT_OPTIONS.find(
                    (option) =>
                      `${option.field}-${option.order}` === event.target.value,
                  );
                  if (selected) {
                    onSortChange(selected.field, selected.order);
                  }
                }}
                title={t('spaceBrowser.sortBy')}
                value={`${sortBy}-${sortOrder}`}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={`${option.field}-${option.order}`} value={`${option.field}-${option.order}`}>
                    {t(option.labelKey)}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" className="sdwb-sort__icon" size={11} />
            </span>

            <div aria-label={t('spaceBrowser.viewMode')} className="sdwb-view-switch" role="group">
              <button
                aria-label={t('spaceBrowser.listView')}
                aria-pressed={viewMode === 'list'}
                className={`sdwb-view-button${viewMode === 'list' ? ' is-active' : ''}`}
                onClick={() => onViewModeChange('list')}
                title={t('spaceBrowser.listView')}
                type="button"
              >
                <LayoutList aria-hidden="true" size={14} />
              </button>
              <button
                aria-label={t('spaceBrowser.gridView')}
                aria-pressed={viewMode === 'grid'}
                className={`sdwb-view-button${viewMode === 'grid' ? ' is-active' : ''}`}
                onClick={() => onViewModeChange('grid')}
                title={t('spaceBrowser.gridView')}
                type="button"
              >
                <Grid aria-hidden="true" size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
