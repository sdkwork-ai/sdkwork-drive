/* @vitest-environment jsdom */

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "sdkwork-drive-pc-commons";
import { FileBrowserHeader, type FileBrowserHeaderProps } from "./FileBrowserHeader";
import { DEFAULT_DRIVE_FILE_FILTER, type DriveFileFilter } from "./fileBrowserFilter";
import type { FileBrowserFilterPanelId } from "./FileBrowserFilterBar";

afterEach(cleanup);

function renderHeader({
  filter = DEFAULT_DRIVE_FILE_FILTER,
  openFilterPanel = null,
}: {
  filter?: DriveFileFilter;
  openFilterPanel?: FileBrowserFilterPanelId | null;
} = {}) {
  const onFilterChange = vi.fn();
  const onOpenFilterPanelChange = vi.fn();
  const props: FileBrowserHeaderProps = {
    searchQuery: "",
    onSearchQueryChange: vi.fn(),
    filter,
    onFilterChange,
    currentUserId: "user-1",
    openFilterPanel,
    onOpenFilterPanelChange,
    sectionTitle: "My Storage",
    canCreateFolder: true,
    canUpload: true,
    canEmptyTrash: false,
    onCreateFolder: vi.fn(),
    onUpload: vi.fn(),
    currentFolderId: null,
    breadcrumbFiles: [],
    onNavigateFolder: vi.fn(),
    itemCount: 12,
    sortBy: "name",
    sortOrder: "asc",
    onSortChange: vi.fn(),
    viewMode: "list",
    onViewModeChange: vi.fn(),
  };

  render(
    <LanguageProvider defaultLanguage="en-US">
      <FileBrowserHeader {...props} />
    </LanguageProvider>,
  );

  return { onFilterChange, onOpenFilterPanelChange };
}

describe("FileBrowserHeader filter row", () => {
  it("renders one independent dropdown control per condition", () => {
    renderHeader();

    expect(screen.getByRole("button", { name: /^type$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^modified$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^source$/i })).toBeTruthy();
  });

  it("opens only the requested dropdown", () => {
    const { onOpenFilterPanelChange } = renderHeader();

    fireEvent.click(screen.getByRole("button", { name: /^type$/i }));

    expect(onOpenFilterPanelChange).toHaveBeenCalledWith("types");
  });

  it("applies the selected file type immediately from the type dropdown", () => {
    const { onFilterChange } = renderHeader({ openFilterPanel: "types" });

    fireEvent.click(screen.getByRole("menuitemradio", { name: "PDF" }));

    expect(onFilterChange).toHaveBeenCalledWith(
      expect.objectContaining({ types: ["pdf"] }),
    );
  });

  it("shows the selected type as a checked row and deselects on a second click", () => {
    const { onFilterChange } = renderHeader({
      filter: { ...DEFAULT_DRIVE_FILE_FILTER, types: ["pdf"] },
      openFilterPanel: "types",
    });

    const selected = screen.getByRole("menuitemradio", { name: "PDF" });
    expect(selected.getAttribute("aria-checked")).toBe("true");

    fireEvent.click(selected);

    expect(onFilterChange).toHaveBeenCalledWith(
      expect.objectContaining({ types: [] }),
    );
  });

  it("applies a relative modified range from the date dropdown", () => {
    const { onFilterChange } = renderHeader({ openFilterPanel: "modified" });

    fireEvent.click(screen.getByRole("radio", { name: "Last 7 days" }));
    fireEvent.click(screen.getByRole("button", { name: /apply/i }));

    expect(onFilterChange).toHaveBeenCalledWith(
      expect.objectContaining({ modified: "last7days" }),
    );
  });

  it("shows the active value and clears it from the chip x button", () => {
    const { onFilterChange } = renderHeader({
      filter: { ...DEFAULT_DRIVE_FILE_FILTER, types: ["pdf"], modified: "last7days" },
    });

    expect(screen.getByRole("button", { name: "PDF" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /clear type filter/i }));

    expect(onFilterChange).toHaveBeenCalledWith(
      expect.objectContaining({ types: [], modified: "last7days" }),
    );
  });
});
