import { describe, expect, it } from "vitest";
import type { DriveFile } from "sdkwork-drive-pc-types";
import {
  DEFAULT_DRIVE_FILE_FILTER,
  classifyDriveFileType,
  countDriveFileFilterConditions,
  createDriveFileFilterMatcher,
  isDefaultDriveFileFilter,
  matchesDriveFileFilter,
  resolveDriveFileModifiedLabel,
  resolveModifiedRangeBounds,
  type DriveFileFilter,
} from "./fileBrowserFilter";

function file(
  overrides: Partial<DriveFile> & Pick<DriveFile, "id" | "name">,
): DriveFile {
  return {
    type: "file",
    ownerId: "user-1",
    updatedAt: "2026-01-15T10:00:00.000Z",
    size: 1,
    ...overrides,
  } as DriveFile;
}

function filter(overrides: Partial<DriveFileFilter> = {}): DriveFileFilter {
  return {
    ...DEFAULT_DRIVE_FILE_FILTER,
    types: [],
    ...overrides,
  };
}

describe("classifyDriveFileType", () => {
  it("classifies folders regardless of mime type", () => {
    expect(classifyDriveFileType({ type: "folder", name: "Reports", mimeType: undefined })).toBe(
      "folder",
    );
  });

  it.each([
    ["budget.xlsx", "spreadsheet"],
    ["deck.pptx", "presentation"],
    ["contract.docx", "document"],
    ["scan.pdf", "pdf"],
    ["photo.JPG", "image"],
    ["clip.mp4", "video"],
    ["track.flac", "audio"],
    ["bundle.7z", "archive"],
    ["readme.md", "text"],
    ["server.rs", "code"],
  ])("classifies %s by extension", (name, expected) => {
    expect(classifyDriveFileType({ type: "file", name, mimeType: undefined })).toBe(expected);
  });

  it("falls back to mime type when the extension is unknown", () => {
    expect(
      classifyDriveFileType({
        type: "file",
        name: "export",
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    ).toBe("spreadsheet");
  });

  it("classifies unknown binaries as other files", () => {
    expect(
      classifyDriveFileType({ type: "file", name: "blob.bin", mimeType: "application/octet-stream" }),
    ).toBe("other");
  });
});

describe("drive file filter matcher", () => {
  it("matches every row with the default filter", () => {
    const matcher = createDriveFileFilterMatcher(DEFAULT_DRIVE_FILE_FILTER);
    expect(isDefaultDriveFileFilter(DEFAULT_DRIVE_FILE_FILTER)).toBe(true);
    expect(matcher(file({ id: "1", name: "a.pdf" }))).toBe(true);
    expect(matcher(file({ id: "2", name: "b", type: "folder" }))).toBe(true);
  });

  it("keeps only the selected types", () => {
    const rows = [
      file({ id: "pdf", name: "report.pdf" }),
      file({ id: "img", name: "cover.png" }),
      file({ id: "folder", name: "archive", type: "folder" }),
    ];
    const active = filter({ types: ["pdf", "image"] });

    expect(rows.filter((row) => matchesDriveFileFilter(row, active)).map((row) => row.id)).toEqual([
      "pdf",
      "img",
    ]);
  });

  it("filters the current day when Today is selected", () => {
    const now = new Date(2026, 11, 6, 15, 30);
    const active = filter({ modified: "today" });

    expect(
      matchesDriveFileFilter(
        file({ id: "today", name: "a.txt", updatedAt: new Date(2026, 11, 6, 9, 0).toISOString() }),
        active,
        { now },
      ),
    ).toBe(true);
    expect(
      matchesDriveFileFilter(
        file({ id: "yesterday", name: "b.txt", updatedAt: new Date(2026, 11, 5, 23, 0).toISOString() }),
        active,
        { now },
      ),
    ).toBe(false);
  });

  it("filters the last 7 days and last 30 days windows", () => {
    const now = new Date(2026, 11, 6, 12, 0);
    const last7 = filter({ modified: "last7days" });
    const last30 = filter({ modified: "last30days" });

    const threeDaysAgo = file({
      id: "recent",
      name: "a.txt",
      updatedAt: new Date(2026, 11, 3, 12, 0).toISOString(),
    });
    const twentyDaysAgo = file({
      id: "month",
      name: "b.txt",
      updatedAt: new Date(2026, 10, 16, 12, 0).toISOString(),
    });

    expect(matchesDriveFileFilter(threeDaysAgo, last7, { now })).toBe(true);
    expect(matchesDriveFileFilter(twentyDaysAgo, last7, { now })).toBe(false);
    expect(matchesDriveFileFilter(twentyDaysAgo, last30, { now })).toBe(true);
  });

  it("filters calendar years", () => {
    const now = new Date(2026, 5, 1);
    const thisYear = filter({ modified: "thisYear" });
    const lastYear = filter({ modified: "lastYear" });
    const row2025 = file({
      id: "old",
      name: "a.txt",
      updatedAt: new Date(2025, 3, 1).toISOString(),
    });

    expect(matchesDriveFileFilter(row2025, thisYear, { now })).toBe(false);
    expect(matchesDriveFileFilter(row2025, lastYear, { now })).toBe(true);
  });

  it("treats the custom end date as inclusive", () => {
    const active = filter({ modified: "custom", modifiedFrom: "2026-01-01", modifiedTo: "2026-01-31" });
    const bounds = resolveModifiedRangeBounds(active, new Date(2026, 5, 1));

    expect(bounds).toBeDefined();
    expect(
      matchesDriveFileFilter(
        file({ id: "last-day", name: "a.txt", updatedAt: new Date(2026, 0, 31, 23, 59).toISOString() }),
        active,
      ),
    ).toBe(true);
    expect(
      matchesDriveFileFilter(
        file({ id: "next-day", name: "b.txt", updatedAt: new Date(2026, 1, 1, 0, 1).toISOString() }),
        active,
      ),
    ).toBe(false);
  });

  it("ignores an empty custom range", () => {
    const active = filter({ modified: "custom" });
    expect(isDefaultDriveFileFilter(active)).toBe(true);
  });

  it("requires the signed-in user for the owned scope", () => {
    const active = filter({ owner: "owned" });
    const mine = file({ id: "mine", name: "a.txt", ownerId: "user-1" });
    const shared = file({ id: "shared", name: "b.txt", ownerId: "user-2" });

    expect(matchesDriveFileFilter(mine, active, { currentUserId: "user-1" })).toBe(true);
    expect(matchesDriveFileFilter(shared, active, { currentUserId: "user-1" })).toBe(false);
    expect(matchesDriveFileFilter(mine, active)).toBe(false);
  });

  it("counts each active condition once", () => {
    expect(countDriveFileFilterConditions(DEFAULT_DRIVE_FILE_FILTER)).toBe(0);
    expect(
      countDriveFileFilterConditions(
        filter({ types: ["pdf", "image"], modified: "last7days", owner: "owned" }),
      ),
    ).toBe(4);
  });

  it("labels the active date condition", () => {
    const t = (key: string, params?: Record<string, string | number>) =>
      params ? `${key}:${Object.values(params).join(",")}` : key;

    expect(resolveDriveFileModifiedLabel(filter({ modified: "last30days" }), t)).toBe(
      "fileBrowser.filters.last30days",
    );
    expect(
      resolveDriveFileModifiedLabel(
        filter({ modified: "custom", modifiedFrom: "2026-01-01", modifiedTo: "2026-02-01" }),
        t,
      ),
    ).toBe("2026-01-01 – 2026-02-01");
  });
});
