import { useEffect } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface SpaceBrowserActionItem {
  key: string;
  label: string;
  icon: LucideIcon;
  tone?: 'danger';
  onSelect: () => void;
}

interface SpaceBrowserActionMenuProps {
  label: string;
  items: SpaceBrowserActionItem[];
  onClose: () => void;
}

/**
 * Row-level action menu.
 *
 * A full-viewport transparent backdrop closes the menu on the next click; the
 * menu itself is anchored inside the row's action cell so it follows the row
 * without portal bookkeeping.
 */
export function SpaceBrowserActionMenu({
  label,
  items,
  onClose,
}: SpaceBrowserActionMenuProps) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <>
      <button
        aria-hidden="true"
        className="sdwb-menu-backdrop"
        onClick={(event) => {
          event.stopPropagation();
          onClose();
        }}
        tabIndex={-1}
        type="button"
      />
      <div
        aria-label={label}
        className="sdwb-menu"
        onClick={(event) => event.stopPropagation()}
        role="menu"
      >
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              className={`sdwb-menu__item${item.tone === 'danger' ? ' is-danger' : ''}`}
              key={item.key}
              onClick={(event) => {
                event.stopPropagation();
                onClose();
                item.onSelect();
              }}
              role="menuitem"
              type="button"
            >
              <Icon aria-hidden="true" size={14} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
