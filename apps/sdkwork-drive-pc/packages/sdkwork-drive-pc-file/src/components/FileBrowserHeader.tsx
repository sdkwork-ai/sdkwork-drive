import React from "react";
import {
  ArrowUpDown,
  FolderPlus,
  Grid,
  LayoutList,
  MapPin,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useTranslation } from "sdkwork-drive-pc-commons";
import type { DriveFile } from "sdkwork-drive-pc-types";
import { Breadcrumbs } from "./Breadcrumbs";
import {
  FileBrowserFilterBar,
  type FileBrowserFilterPanelId,
} from "./FileBrowserFilterBar";
import type { DriveFileFilter } from "./fileBrowserFilter";

type SortField = "name" | "owner" | "lastModified" | "contentLength" | "type";
type SortOrder = "asc" | "desc";
type ViewMode = "list" | "grid";

export interface FileBrowserHeaderProps {
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  filter: DriveFileFilter;
  onFilterChange: (filter: DriveFileFilter) => void;
  /** Signed-in user id; enables the "owned by me" source scope. */
  currentUserId?: string;
  openFilterPanel: FileBrowserFilterPanelId | null;
  onOpenFilterPanelChange: (panel: FileBrowserFilterPanelId | null) => void;
  sectionTitle: string;
  canCreateFolder: boolean;
  canUpload: boolean;
  canEmptyTrash?: boolean;
  onCreateFolder: () => void;
  onUpload: () => void;
  onEmptyTrash?: () => void;
  currentFolderId: string | null;
  breadcrumbFiles: DriveFile[];
  onNavigateFolder: (folderId: string | null) => void;
  itemCount: number | null;
  /** True while more pages exist, so the count is a lower bound. */
  hasMoreItems?: boolean;
  sortBy: SortField;
  sortOrder: SortOrder;
  onSortChange: (field: SortField, order: SortOrder) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

export function FileBrowserHeader({
  searchQuery,
  onSearchQueryChange,
  filter,
  onFilterChange,
  currentUserId,
  openFilterPanel,
  onOpenFilterPanelChange,
  sectionTitle,
  canCreateFolder,
  canUpload,
  canEmptyTrash = false,
  onCreateFolder,
  onUpload,
  onEmptyTrash,
  currentFolderId,
  breadcrumbFiles,
  onNavigateFolder,
  itemCount,
  hasMoreItems = false,
  sortBy,
  sortOrder,
  onSortChange,
  viewMode,
  onViewModeChange,
}: FileBrowserHeaderProps) {
  const { t } = useTranslation();
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const trimmedSearchQuery = searchQuery.trim();
  const isSearching = trimmedSearchQuery.length > 0;
  const searchPlaceholder = `${t("fileBrowser.searchPlaceholder")} ${sectionTitle}...`;

  // "/" is the drive-industry convention for jumping to search (Google Drive,
  // Dropbox). It must never hijack typing inside an editor or a dialog field.
  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target) {
        const tagName = target.tagName;
        if (
          tagName === "INPUT"
          || tagName === "TEXTAREA"
          || tagName === "SELECT"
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
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onOpenFilterPanelChange]);

  return (
    <header className="sdkwork-drive-file-header shrink-0 select-none">
      <div className="sdkwork-drive-file-header__command">
        <div className="sdkwork-drive-file-header__search-bar">
          <FileBrowserFilterBar
            filter={filter}
            onFilterChange={onFilterChange}
            currentUserId={currentUserId}
            openPanel={openFilterPanel}
            onOpenPanelChange={onOpenFilterPanelChange}
          />

          <div className="sdkwork-drive-file-header__search">
            <Search
              className="sdkwork-drive-file-header__search-icon"
              size={16}
              aria-hidden
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchQueryChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && searchQuery) {
                  event.preventDefault();
                  onSearchQueryChange("");
                }
              }}
              placeholder={searchPlaceholder}
              className="sdkwork-drive-file-header__search-input"
              aria-label={searchPlaceholder}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchQueryChange("")}
                className="sdkwork-drive-file-header__search-clear"
                aria-label={t("fileBrowser.clearSearch")}
                title={t("fileBrowser.clearSearch")}
              >
                <X size={14} />
              </button>
            ) : null}
          </div>
        </div>

        {(canCreateFolder || canUpload || canEmptyTrash) && (
          <div className="sdkwork-drive-file-header__actions" role="group">
            {canEmptyTrash && onEmptyTrash && (
              <button
                type="button"
                onClick={onEmptyTrash}
                className="sdkwork-drive-file-header__btn sdkwork-drive-file-header__btn--secondary"
                title={t("fileBrowser.emptyTrash")}
              >
                <Trash2 size={15} strokeWidth={2.25} />
                <span className="hidden md:inline">{t("fileBrowser.emptyTrash")}</span>
              </button>
            )}
            {canCreateFolder && (
              <button
                type="button"
                onClick={onCreateFolder}
                className="sdkwork-drive-file-header__btn sdkwork-drive-file-header__btn--secondary"
                aria-label={t("fileBrowser.createFolder")}
                title={t("fileBrowser.createFolder")}
              >
                <FolderPlus size={15} strokeWidth={2.25} />
                <span className="hidden md:inline">{t("fileBrowser.newFolder")}</span>
              </button>
            )}
            {canUpload && (
              <button
                type="button"
                onClick={onUpload}
                className="sdkwork-drive-file-header__btn sdkwork-drive-file-header__btn--primary"
                title={t("sidebar.upload")}
              >
                <Plus size={15} strokeWidth={2.75} />
                <span className="hidden md:inline">{t("sidebar.upload")}</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="sdkwork-drive-file-header__location">
        <div className="sdkwork-drive-file-header__path">
          {isSearching ? (
            <div className="sdkwork-drive-file-header__search-scope">
              <Search size={12} strokeWidth={2.4} aria-hidden />
              <span className="sdkwork-drive-file-header__search-scope-label">
                {t("fileBrowser.searchResultsFor", { query: trimmedSearchQuery })}
              </span>
            </div>
          ) : (
            <>
              <span className="sdkwork-drive-file-header__location-label hidden sm:inline-flex">
                <MapPin size={11} strokeWidth={2.5} aria-hidden />
                {t("fileBrowser.currentLocation")}
              </span>
              <div className="sdkwork-drive-file-header__breadcrumb">
                <Breadcrumbs
                  variant="inline"
                  currentFolderId={currentFolderId}
                  allFiles={breadcrumbFiles}
                  sectionTitle={sectionTitle}
                  onNavigate={onNavigateFolder}
                />
              </div>
            </>
          )}
        </div>

        <div className="sdkwork-drive-file-header__meta">
          {itemCount !== null && (
            <span className="sdkwork-drive-file-header__count" aria-live="polite">
              {itemCount}
              {hasMoreItems ? "+" : ""}{" "}
              {itemCount === 1
                ? t("fileBrowser.itemsSingular")
                : t("fileBrowser.itemsPlural")}
            </span>
          )}

          <div className="sdkwork-drive-file-header__toolbar">
            <div className="sdkwork-drive-file-header__sort">
              <select
                value={`${sortBy}-${sortOrder}`}
                onChange={(event) => {
                  const [field, order] = event.target.value.split("-") as [
                    SortField,
                    SortOrder,
                  ];
                  onSortChange(field, order);
                }}
                className="sdkwork-drive-file-header__sort-select"
                title={t("fileBrowser.sortBy")}
                aria-label={t("fileBrowser.sortBy")}
              >
                <option value="name-asc">
                  {t("fileBrowser.sortNameAsc")}
                </option>
                <option value="name-desc">
                  {t("fileBrowser.sortNameDesc")}
                </option>
                <option value="lastModified-desc">
                  {t("fileBrowser.sortModifiedNewest")}
                </option>
                <option value="lastModified-asc">
                  {t("fileBrowser.sortModifiedOldest")}
                </option>
                <option value="contentLength-desc">
                  {t("fileBrowser.sortSizeLargest")}
                </option>
                <option value="contentLength-asc">
                  {t("fileBrowser.sortSizeSmallest")}
                </option>
                <option value="type-asc">
                  {t("fileBrowser.sortTypeAsc")}
                </option>
                <option value="type-desc">
                  {t("fileBrowser.sortTypeDesc")}
                </option>
                <option value="owner-asc">
                  {t("fileBrowser.sortOwnerAsc")}
                </option>
                <option value="owner-desc">
                  {t("fileBrowser.sortOwnerDesc")}
                </option>
              </select>
              <ArrowUpDown
                size={11}
                className="sdkwork-drive-file-header__sort-icon"
                aria-hidden
              />
            </div>

            <div
              className="sdkwork-drive-file-header__view-switch"
              role="group"
              aria-label={t("fileBrowser.viewMode")}
            >
              <button
                type="button"
                onClick={() => onViewModeChange("list")}
                className={`sdkwork-drive-file-header__view-btn ${
                  viewMode === "list" ? "is-active" : ""
                }`}
                title={t("fileBrowser.list")}
                aria-label={t("fileBrowser.list")}
                aria-pressed={viewMode === "list"}
              >
                <LayoutList size={14} strokeWidth={2.25} />
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange("grid")}
                className={`sdkwork-drive-file-header__view-btn ${
                  viewMode === "grid" ? "is-active" : ""
                }`}
                title={t("fileBrowser.grid")}
                aria-label={t("fileBrowser.grid")}
                aria-pressed={viewMode === "grid"}
              >
                <Grid size={14} strokeWidth={2.25} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
