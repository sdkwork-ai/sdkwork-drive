import React from "react";
import {
  Archive,
  Check,
  ChevronDown,
  File,
  FileCode,
  FileImage,
  FileText,
  Folder,
  Music,
  Presentation,
  Table2,
  Type,
  Video,
  X,
} from "lucide-react";
import { useTranslation } from "sdkwork-drive-pc-commons";
import {
  DRIVE_FILE_FILTER_TYPE_OPTIONS,
  resolveDriveFileModifiedLabel,
  resolveDriveFileTypeLabel,
  type DriveFileFilter,
  type DriveFileModifiedRange,
  type DriveFileTypeKind,
} from "./fileBrowserFilter";

/** Which filter dropdown is open; only one is open at a time. */
export type FileBrowserFilterPanelId = "types" | "modified" | "owner";

type FilterIcon = React.ComponentType<{ size?: number; color?: string; className?: string }>;

/** Drive-style type icons are colour coded; the tint lives here, not in CSS. */
const TYPE_ICON_COLORS: Record<DriveFileTypeKind, string> = {
  folder: "#5f6368",
  document: "#4285f4",
  spreadsheet: "#0f9d58",
  presentation: "#f4b400",
  image: "#ea4335",
  video: "#7c4dff",
  text: "#4285f4",
  code: "#ea4335",
  pdf: "#ea4335",
  archive: "#5f6368",
  audio: "#ea4335",
  other: "#5f6368",
};

const TYPE_ICONS: Record<DriveFileTypeKind, FilterIcon> = {
  folder: Folder,
  document: FileText,
  spreadsheet: Table2,
  presentation: Presentation,
  image: FileImage,
  video: Video,
  audio: Music,
  archive: Archive,
  text: Type,
  code: FileCode,
  pdf: FileText,
  other: File,
};

const MODIFIED_PRESETS: ReadonlyArray<DriveFileModifiedRange> = [
  "today",
  "last7days",
  "last30days",
  "thisYear",
  "lastYear",
];

export interface FileBrowserFilterBarProps {
  filter: DriveFileFilter;
  onFilterChange: (filter: DriveFileFilter) => void;
  /** Required for the "owned by me" source scope. */
  currentUserId?: string;
  openPanel: FileBrowserFilterPanelId | null;
  onOpenPanelChange: (panel: FileBrowserFilterPanelId | null) => void;
}

/**
 * Drive-style filter row: one chip per condition (type, modified date, source).
 * Each chip opens its own dropdown, the selected type shows a check mark in a
 * single-column list, and an active chip exposes an inline clear (x) button.
 */
export function FileBrowserFilterBar({
  filter,
  onFilterChange,
  currentUserId,
  openPanel,
  onOpenPanelChange,
}: FileBrowserFilterBarProps) {
  const { t } = useTranslation();
  const barRef = React.useRef<HTMLDivElement>(null);
  const selectedType = filter.types[0];
  const selectedTypeLabel = selectedType
    ? resolveDriveFileTypeLabel(selectedType, t)
    : undefined;
  const modifiedLabel = resolveDriveFileModifiedLabel(filter, t);

  React.useEffect(() => {
    if (!openPanel) {
      return undefined;
    }
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (target && barRef.current?.contains(target)) {
        return;
      }
      onOpenPanelChange(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onOpenPanelChange(null);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onOpenPanelChange, openPanel]);

  const togglePanel = (panel: FileBrowserFilterPanelId) => {
    onOpenPanelChange(openPanel === panel ? null : panel);
  };

  return (
    <div
      ref={barRef}
      className="sdkwork-drive-filter-bar"
      role="toolbar"
      aria-label={t("fileBrowser.filters.title")}
    >
      <FilterChip
        label={selectedTypeLabel ?? t("fileBrowser.filters.types")}
        active={Boolean(selectedTypeLabel)}
        isOpen={openPanel === "types"}
        onToggle={() => togglePanel("types")}
        clearLabel={t("fileBrowser.filters.clearType")}
        onClear={() => onFilterChange({ ...filter, types: [] })}
      >
        {openPanel === "types" ? (
          <TypeFilterPanel
            selectedType={selectedType}
            onSelect={(kind) => {
              // Drive applies the type immediately; the chip shows the value
              // while the menu stays open so the check mark is visible.
              onFilterChange({ ...filter, types: kind ? [kind] : [] });
            }}
          />
        ) : null}
      </FilterChip>

      <FilterChip
        label={modifiedLabel ?? t("fileBrowser.filters.modified")}
        active={Boolean(modifiedLabel)}
        isOpen={openPanel === "modified"}
        onToggle={() => togglePanel("modified")}
        clearLabel={t("fileBrowser.filters.clearModified")}
        onClear={() =>
          onFilterChange({
            ...filter,
            modified: "any",
            modifiedFrom: undefined,
            modifiedTo: undefined,
          })
        }
      >
        {openPanel === "modified" ? (
          <ModifiedFilterPanel
            appliedFilter={filter}
            onApply={(next) => {
              onFilterChange(next);
              onOpenPanelChange(null);
            }}
            onClose={() => onOpenPanelChange(null)}
          />
        ) : null}
      </FilterChip>

      {currentUserId ? (
        <FilterChip
          label={
            filter.owner === "owned"
              ? t("fileBrowser.filters.ownerMine")
              : t("fileBrowser.filters.owner")
          }
          active={filter.owner === "owned"}
          isOpen={openPanel === "owner"}
          onToggle={() => togglePanel("owner")}
          clearLabel={t("fileBrowser.filters.clearOwner")}
          onClear={() => onFilterChange({ ...filter, owner: "any" })}
        >
          {openPanel === "owner" ? (
            <OwnerFilterPanel
              appliedFilter={filter}
              onApply={(owner) => {
                onFilterChange({ ...filter, owner });
                onOpenPanelChange(null);
              }}
              onClose={() => onOpenPanelChange(null)}
            />
          ) : null}
        </FilterChip>
      ) : null}
    </div>
  );
}

function FilterChip({
  label,
  active,
  isOpen,
  onToggle,
  onClear,
  clearLabel,
  children,
}: {
  label: string;
  active: boolean;
  isOpen: boolean;
  onToggle: () => void;
  onClear: () => void;
  clearLabel: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="sdkwork-drive-filter-bar__control">
      <div className={`sdkwork-drive-filter-bar__chip${active ? " is-active" : ""}`}>
        <button
          type="button"
          className="sdkwork-drive-filter-bar__trigger"
          onClick={onToggle}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-label={label}
          title={label}
        >
          <span className="sdkwork-drive-filter-bar__label">{label}</span>
          <ChevronDown
            size={14}
            aria-hidden
            className="sdkwork-drive-filter-bar__caret"
          />
        </button>
        {active ? (
          <button
            type="button"
            className="sdkwork-drive-filter-bar__remove"
            onClick={onClear}
            aria-label={clearLabel}
            title={clearLabel}
          >
            <X size={13} strokeWidth={2.2} aria-hidden />
          </button>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function TypeFilterPanel({
  selectedType,
  onSelect,
}: {
  selectedType?: DriveFileTypeKind;
  onSelect: (kind: DriveFileTypeKind | undefined) => void;
}) {
  const { t } = useTranslation();
  return (
    <FilterPopoverShell label={t("fileBrowser.filters.types")} size="types">
      <div className="sdkwork-drive-filter-menu__type-list" role="menu">
        {DRIVE_FILE_FILTER_TYPE_OPTIONS.map((option) => {
          const Icon = TYPE_ICONS[option.kind];
          const isSelected = selectedType === option.kind;
          return (
            <button
              key={option.kind}
              type="button"
              role="menuitemradio"
              aria-checked={isSelected}
              className={`sdkwork-drive-filter-menu__list-row${
                isSelected ? " is-selected" : ""
              }`}
              onClick={() => onSelect(isSelected ? undefined : option.kind)}
            >
              <span className="sdkwork-drive-filter-menu__list-icon" aria-hidden>
                {isSelected ? (
                  <Check size={18} strokeWidth={2.8} color="#1a73e8" />
                ) : (
                  <Icon size={18} color={TYPE_ICON_COLORS[option.kind]} />
                )}
              </span>
              <span className="sdkwork-drive-filter-menu__option-label">
                {t(option.labelKey)}
              </span>
            </button>
          );
        })}
      </div>
    </FilterPopoverShell>
  );
}

function ModifiedFilterPanel({
  appliedFilter,
  onApply,
  onClose,
}: {
  appliedFilter: DriveFileFilter;
  onApply: (filter: DriveFileFilter) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [modified, setModified] = React.useState<DriveFileModifiedRange>(appliedFilter.modified);
  const [from, setFrom] = React.useState<string | undefined>(appliedFilter.modifiedFrom);
  const [to, setTo] = React.useState<string | undefined>(appliedFilter.modifiedTo);
  const currentYear = new Date().getFullYear();

  const selectModified = (value: DriveFileModifiedRange) => {
    setModified(value);
    if (value !== "custom") {
      setFrom(undefined);
      setTo(undefined);
    }
  };

  const normalized = normalizeModified(modified, from, to);
  const isDirty =
    normalized.modified !== appliedFilter.modified
    || (normalized.modifiedFrom ?? "") !== (appliedFilter.modifiedFrom ?? "")
    || (normalized.modifiedTo ?? "") !== (appliedFilter.modifiedTo ?? "");

  return (
    <FilterPopoverShell label={t("fileBrowser.filters.modified")} size="modified">
      <div className="sdkwork-drive-filter-menu__body">
        <div
          className="sdkwork-drive-filter-menu__list"
          role="radiogroup"
          aria-label={t("fileBrowser.filters.modified")}
        >
          <FilterRadioRow
            checked={modified === "any"}
            label={t("fileBrowser.filters.anyTime")}
            onSelect={() => selectModified("any")}
          />
          {MODIFIED_PRESETS.map((preset) => (
            <FilterRadioRow
              key={preset}
              checked={modified === preset}
              label={t(`fileBrowser.filters.${preset}`, {
                year: preset === "thisYear" ? currentYear : currentYear - 1,
              })}
              onSelect={() => selectModified(preset)}
            />
          ))}
          <FilterRadioRow
            checked={modified === "custom"}
            label={t("fileBrowser.filters.customRange")}
            onSelect={() => selectModified("custom")}
          />
          {modified === "custom" ? (
            <div className="sdkwork-drive-filter-menu__date-range">
              <label className="sdkwork-drive-filter-menu__date-field">
                <span>{t("fileBrowser.filters.from")}</span>
                <input
                  type="date"
                  value={from ?? ""}
                  max={to || undefined}
                  onChange={(event) => setFrom(event.target.value || undefined)}
                />
              </label>
              <label className="sdkwork-drive-filter-menu__date-field">
                <span>{t("fileBrowser.filters.to")}</span>
                <input
                  type="date"
                  value={to ?? ""}
                  min={from || undefined}
                  onChange={(event) => setTo(event.target.value || undefined)}
                />
              </label>
            </div>
          ) : null}
        </div>
      </div>
      <FilterFooter
        clearDisabled={modified === "any" && !from && !to}
        applyDisabled={!isDirty}
        onClear={() => {
          setModified("any");
          setFrom(undefined);
          setTo(undefined);
        }}
        onCancel={onClose}
        onApply={() => onApply({ ...appliedFilter, ...normalized })}
      />
    </FilterPopoverShell>
  );
}

function OwnerFilterPanel({
  appliedFilter,
  onApply,
  onClose,
}: {
  appliedFilter: DriveFileFilter;
  onApply: (owner: DriveFileFilter["owner"]) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [owner, setOwner] = React.useState<DriveFileFilter["owner"]>(appliedFilter.owner);

  return (
    <FilterPopoverShell label={t("fileBrowser.filters.owner")} size="owner">
      <div className="sdkwork-drive-filter-menu__body">
        <div
          className="sdkwork-drive-filter-menu__list"
          role="radiogroup"
          aria-label={t("fileBrowser.filters.owner")}
        >
          <FilterRadioRow
            checked={owner === "any"}
            label={t("fileBrowser.filters.ownerAny")}
            onSelect={() => setOwner("any")}
          />
          <FilterRadioRow
            checked={owner === "owned"}
            label={t("fileBrowser.filters.ownerMine")}
            onSelect={() => setOwner("owned")}
          />
        </div>
      </div>
      <FilterFooter
        clearDisabled={owner === "any"}
        applyDisabled={owner === appliedFilter.owner}
        onClear={() => setOwner("any")}
        onCancel={onClose}
        onApply={() => onApply(owner)}
      />
    </FilterPopoverShell>
  );
}

function FilterPopoverShell({
  label,
  size,
  children,
}: {
  label: string;
  size: "types" | "modified" | "owner";
  children: React.ReactNode;
}) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    panelRef.current?.focus();
  }, []);
  return (
    <div
      ref={panelRef}
      className={`sdkwork-drive-filter-menu sdkwork-drive-filter-menu--${size}`}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
    >
      {children}
    </div>
  );
}

function FilterFooter({
  clearDisabled,
  applyDisabled,
  onClear,
  onCancel,
  onApply,
}: {
  clearDisabled: boolean;
  applyDisabled: boolean;
  onClear: () => void;
  onCancel: () => void;
  onApply: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="sdkwork-drive-filter-menu__footer">
      <button
        type="button"
        className="sdkwork-drive-filter-menu__clear"
        onClick={onClear}
        disabled={clearDisabled}
      >
        {t("fileBrowser.filters.clearAll")}
      </button>
      <div className="sdkwork-drive-filter-menu__footer-actions">
        <button type="button" className="sdkwork-drive-filter-menu__button" onClick={onCancel}>
          {t("fileBrowser.cancel")}
        </button>
        <button
          type="button"
          className="sdkwork-drive-filter-menu__button is-primary"
          onClick={onApply}
          disabled={applyDisabled}
        >
          {t("fileBrowser.filters.apply")}
        </button>
      </div>
    </div>
  );
}

function FilterRadioRow({
  checked,
  label,
  onSelect,
}: {
  checked: boolean;
  label: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      className={`sdkwork-drive-filter-menu__list-row${checked ? " is-selected" : ""}`}
      onClick={onSelect}
    >
      <span className="sdkwork-drive-filter-menu__list-icon" aria-hidden>
        {checked ? <Check size={18} strokeWidth={2.8} color="#1a73e8" /> : null}
      </span>
      <span className="sdkwork-drive-filter-menu__option-label">{label}</span>
    </button>
  );
}

function normalizeModified(
  modified: DriveFileModifiedRange,
  from: string | undefined,
  to: string | undefined,
): Pick<DriveFileFilter, "modified" | "modifiedFrom" | "modifiedTo"> {
  if (modified !== "custom") {
    return { modified, modifiedFrom: undefined, modifiedTo: undefined };
  }
  if (!from && !to) {
    return { modified: "any", modifiedFrom: undefined, modifiedTo: undefined };
  }
  return { modified, modifiedFrom: from, modifiedTo: to };
}

