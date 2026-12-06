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
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Translate } from './spaceBrowserFilter';
import {
  SPACE_FILE_FILTER_TYPE_OPTIONS,
  resolveModifiedRangeBounds,
  resolveSpaceFileModifiedLabel,
  resolveSpaceFileTypeLabel,
  type SpaceFileFilter,
  type SpaceFileModifiedRange,
  type SpaceFileTypeKind,
} from './spaceBrowserFilter';
import { useSpaceBrowserTranslation } from './useSpaceBrowserTranslation';

export type SpaceBrowserFilterPanelId = 'types' | 'modified' | 'owner';

const TYPE_ICON_COLORS: Record<SpaceFileTypeKind, string> = {
  folder: '#5f6368',
  document: '#4285f4',
  spreadsheet: '#0f9d58',
  presentation: '#f4b400',
  image: '#ea4335',
  video: '#7c4dff',
  text: '#4285f4',
  code: '#ea4335',
  pdf: '#ea4335',
  archive: '#5f6368',
  audio: '#ea4335',
  other: '#5f6368',
};

const TYPE_ICONS: Record<SpaceFileTypeKind, LucideIcon> = {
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

const MODIFIED_PRESETS: ReadonlyArray<SpaceFileModifiedRange> = [
  'today',
  'last7days',
  'last30days',
  'thisYear',
  'lastYear',
];

interface SpaceBrowserFilterBarProps {
  filter: SpaceFileFilter;
  onFilterChange: (filter: SpaceFileFilter) => void;
  currentUserId?: string;
  openPanel: SpaceBrowserFilterPanelId | null;
  onOpenPanelChange: (panel: SpaceBrowserFilterPanelId | null) => void;
}

/**
 * Drive-style filter row for the space browser.
 *
 * The chip / popover structure is aligned with the drive workspace filter bar:
 * one chip per condition (类型 / 修改时间 / 来源), a single-select type list with
 * a check mark, date presets plus a custom inclusive range, and inline clear
 * buttons. Labels come from the shared `fileBrowser.*` dictionary so the two
 * surfaces cannot drift.
 */
export function SpaceBrowserFilterBar({
  filter,
  onFilterChange,
  currentUserId,
  openPanel,
  onOpenPanelChange,
}: SpaceBrowserFilterBarProps) {
  const { t, tf } = useSpaceBrowserTranslation();
  const barRef = useRef<HTMLDivElement>(null);
  const selectedType = filter.types[0];
  const selectedTypeLabel = selectedType
    ? resolveSpaceFileTypeLabel(selectedType, tf)
    : undefined;
  const modifiedLabel = resolveSpaceFileModifiedLabel(filter, tf);

  useEffect(() => {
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
      if (event.key === 'Escape') {
        onOpenPanelChange(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onOpenPanelChange, openPanel]);

  const togglePanel = (panel: SpaceBrowserFilterPanelId) => {
    onOpenPanelChange(openPanel === panel ? null : panel);
  };

  return (
    <div
      aria-label={tf('filters.title')}
      className="sdwb-filter-bar"
      ref={barRef}
      role="toolbar"
    >
      <FilterChip
        active={Boolean(selectedTypeLabel)}
        clearLabel={tf('filters.clearType')}
        isOpen={openPanel === 'types'}
        label={selectedTypeLabel ?? tf('filters.types')}
        onClear={() => onFilterChange({ ...filter, types: [] })}
        onToggle={() => togglePanel('types')}
      >
        {openPanel === 'types' ? (
          <TypeFilterPanel
            onSelect={(kind) => onFilterChange({ ...filter, types: kind ? [kind] : [] })}
            selectedType={selectedType}
            tf={tf}
          />
        ) : null}
      </FilterChip>

      <FilterChip
        active={Boolean(modifiedLabel)}
        clearLabel={tf('filters.clearModified')}
        isOpen={openPanel === 'modified'}
        label={modifiedLabel ?? tf('filters.modified')}
        onClear={() =>
          onFilterChange({
            ...filter,
            modified: 'any',
            modifiedFrom: undefined,
            modifiedTo: undefined,
          })
        }
        onToggle={() => togglePanel('modified')}
      >
        {openPanel === 'modified' ? (
          <ModifiedFilterPanel
            appliedFilter={filter}
            onApply={(next) => {
              onFilterChange(next);
              onOpenPanelChange(null);
            }}
            onClose={() => onOpenPanelChange(null)}
            tf={tf}
            t={t}
          />
        ) : null}
      </FilterChip>

      {currentUserId ? (
        <FilterChip
          active={filter.owner === 'mine'}
          clearLabel={tf('filters.clearOwner')}
          isOpen={openPanel === 'owner'}
          label={
            filter.owner === 'mine'
              ? t('spaceBrowser.filterOwnerMine')
              : tf('filters.owner')
          }
          onClear={() => onFilterChange({ ...filter, owner: 'any' })}
          onToggle={() => togglePanel('owner')}
        >
          {openPanel === 'owner' ? (
            <OwnerFilterPanel
              appliedFilter={filter}
              onApply={(owner) => {
                onFilterChange({ ...filter, owner });
                onOpenPanelChange(null);
              }}
              onClose={() => onOpenPanelChange(null)}
              t={t}
              tf={tf}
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
  children?: ReactNode;
}) {
  return (
    <div className="sdwb-filter-bar__control">
      <div className={`sdwb-filter-bar__chip${active ? ' is-active' : ''}`}>
        <button
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          aria-label={label}
          className="sdwb-filter-bar__trigger"
          onClick={onToggle}
          title={label}
          type="button"
        >
          <span className="sdwb-filter-bar__label">{label}</span>
          <ChevronDown aria-hidden="true" className="sdwb-filter-bar__caret" size={14} />
        </button>
        {active ? (
          <button
            aria-label={clearLabel}
            className="sdwb-filter-bar__remove"
            onClick={onClear}
            title={clearLabel}
            type="button"
          >
            <X aria-hidden="true" size={13} strokeWidth={2.2} />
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
  tf,
}: {
  selectedType?: SpaceFileTypeKind;
  onSelect: (kind: SpaceFileTypeKind | undefined) => void;
  tf: Translate;
}) {
  return (
    <FilterPopoverShell label={tf('filters.types')} size="types">
      <div className="sdwb-filter-menu__type-list" role="menu">
        {SPACE_FILE_FILTER_TYPE_OPTIONS.map((option) => {
          const Icon = TYPE_ICONS[option.kind];
          const isSelected = selectedType === option.kind;
          return (
            <button
              aria-checked={isSelected}
              className={`sdwb-filter-menu__list-row${isSelected ? ' is-selected' : ''}`}
              key={option.kind}
              onClick={() => onSelect(isSelected ? undefined : option.kind)}
              role="menuitemradio"
              type="button"
            >
              <span aria-hidden="true" className="sdwb-filter-menu__list-icon">
                {isSelected ? (
                  <Check color="#1a73e8" size={18} strokeWidth={2.8} />
                ) : (
                  <Icon color={TYPE_ICON_COLORS[option.kind]} size={18} />
                )}
              </span>
              <span className="sdwb-filter-menu__option-label">
                {tf(option.labelKey)}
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
  tf,
  t,
}: {
  appliedFilter: SpaceFileFilter;
  onApply: (filter: SpaceFileFilter) => void;
  onClose: () => void;
  tf: Translate;
  t: Translate;
}) {
  const [modified, setModified] = useState<SpaceFileModifiedRange>(appliedFilter.modified);
  const [from, setFrom] = useState<string | undefined>(appliedFilter.modifiedFrom);
  const [to, setTo] = useState<string | undefined>(appliedFilter.modifiedTo);
  const currentYear = new Date().getFullYear();

  const selectModified = (value: SpaceFileModifiedRange) => {
    setModified(value);
    if (value !== 'custom') {
      setFrom(undefined);
      setTo(undefined);
    }
  };

  const normalized = normalizeModified(modified, from, to);
  const isDirty =
    normalized.modified !== appliedFilter.modified
    || (normalized.modifiedFrom ?? '') !== (appliedFilter.modifiedFrom ?? '')
    || (normalized.modifiedTo ?? '') !== (appliedFilter.modifiedTo ?? '');

  return (
    <FilterPopoverShell label={tf('filters.modified')} size="modified">
      <div className="sdwb-filter-menu__body">
        <div
          aria-label={tf('filters.modified')}
          className="sdwb-filter-menu__list"
          role="radiogroup"
        >
          <FilterRadioRow
            checked={modified === 'any'}
            label={tf('filters.anyTime')}
            onSelect={() => selectModified('any')}
          />
          {MODIFIED_PRESETS.map((preset) => (
            <FilterRadioRow
              checked={modified === preset}
              key={preset}
              label={tf(`filters.${preset}`, {
                year: preset === 'thisYear' ? currentYear : currentYear - 1,
              })}
              onSelect={() => selectModified(preset)}
            />
          ))}
          <FilterRadioRow
            checked={modified === 'custom'}
            label={tf('filters.customRange')}
            onSelect={() => selectModified('custom')}
          />
          {modified === 'custom' ? (
            <div className="sdwb-filter-menu__date-range">
              <label className="sdwb-filter-menu__date-field">
                <span>{tf('filters.from')}</span>
                <input
                  max={to || undefined}
                  onChange={(event) => setFrom(event.target.value || undefined)}
                  type="date"
                  value={from ?? ''}
                />
              </label>
              <label className="sdwb-filter-menu__date-field">
                <span>{tf('filters.to')}</span>
                <input
                  min={from || undefined}
                  onChange={(event) => setTo(event.target.value || undefined)}
                  type="date"
                  value={to ?? ''}
                />
              </label>
            </div>
          ) : null}
        </div>
      </div>
      <FilterFooter
        applyDisabled={!isDirty}
        clearDisabled={modified === 'any' && !from && !to}
        onApply={() => onApply({ ...appliedFilter, ...normalized })}
        onCancel={onClose}
        onClear={() => {
          setModified('any');
          setFrom(undefined);
          setTo(undefined);
        }}
        t={t}
        tf={tf}
      />
    </FilterPopoverShell>
  );
}

function OwnerFilterPanel({
  appliedFilter,
  onApply,
  onClose,
  tf,
  t,
}: {
  appliedFilter: SpaceFileFilter;
  onApply: (owner: SpaceFileFilter['owner']) => void;
  onClose: () => void;
  tf: Translate;
  t: Translate;
}) {
  const [owner, setOwner] = useState<SpaceFileFilter['owner']>(appliedFilter.owner);
  return (
    <FilterPopoverShell label={tf('filters.owner')} size="owner">
      <div className="sdwb-filter-menu__body">
        <div
          aria-label={tf('filters.owner')}
          className="sdwb-filter-menu__list"
          role="radiogroup"
        >
          <FilterRadioRow
            checked={owner === 'any'}
            label={t('spaceBrowser.filterOwnerAny')}
            onSelect={() => setOwner('any')}
          />
          <FilterRadioRow
            checked={owner === 'mine'}
            label={t('spaceBrowser.filterOwnerMine')}
            onSelect={() => setOwner('mine')}
          />
        </div>
      </div>
      <FilterFooter
        applyDisabled={owner === appliedFilter.owner}
        clearDisabled={owner === 'any'}
        onApply={() => onApply(owner)}
        onCancel={onClose}
        onClear={() => setOwner('any')}
        t={t}
        tf={tf}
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
  size: 'types' | 'modified' | 'owner';
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panelRef.current?.focus();
  }, []);
  return (
    <div
      aria-label={label}
      className={`sdwb-filter-menu sdwb-filter-menu--${size}`}
      ref={panelRef}
      role="dialog"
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
  tf,
  t,
}: {
  clearDisabled: boolean;
  applyDisabled: boolean;
  onClear: () => void;
  onCancel: () => void;
  onApply: () => void;
  tf: Translate;
  t: Translate;
}) {
  return (
    <div className="sdwb-filter-menu__footer">
      <button
        className="sdwb-filter-menu__clear"
        disabled={clearDisabled}
        onClick={onClear}
        type="button"
      >
        {tf('filters.clearAll')}
      </button>
      <div className="sdwb-filter-menu__footer-actions">
        <button className="sdwb-filter-menu__button" onClick={onCancel} type="button">
          {t('spaceBrowser.cancelAction')}
        </button>
        <button
          className="sdwb-filter-menu__button is-primary"
          disabled={applyDisabled}
          onClick={onApply}
          type="button"
        >
          {tf('filters.apply')}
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
      aria-checked={checked}
      className={`sdwb-filter-menu__list-row${checked ? ' is-selected' : ''}`}
      onClick={onSelect}
      role="radio"
      type="button"
    >
      <span aria-hidden="true" className="sdwb-filter-menu__list-icon">
        {checked ? <Check color="#1a73e8" size={18} strokeWidth={2.8} /> : null}
      </span>
      <span className="sdwb-filter-menu__option-label">{label}</span>
    </button>
  );
}

function normalizeModified(
  modified: SpaceFileModifiedRange,
  from: string | undefined,
  to: string | undefined,
): Pick<SpaceFileFilter, 'modified' | 'modifiedFrom' | 'modifiedTo'> {
  if (modified !== 'custom') {
    return { modified, modifiedFrom: undefined, modifiedTo: undefined };
  }
  if (!from && !to) {
    return { modified: 'any', modifiedFrom: undefined, modifiedTo: undefined };
  }
  return { modified, modifiedFrom: from, modifiedTo: to };
}

// Kept for parity with the drive filter module's exported helper.
export function resolveSpaceFilterBounds(filter: SpaceFileFilter): ReturnType<typeof resolveModifiedRangeBounds> {
  return resolveModifiedRangeBounds(filter);
}
