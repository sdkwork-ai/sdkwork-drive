import { useEffect, useMemo, useState } from 'react';
import { HardDrive, LoaderCircle, RefreshCw } from 'lucide-react';
import type { DriveBackendSdkClient } from 'sdkwork-drive-pc-admin-core';
import {
  isDriveRequestCancellationError,
  type DriveFileService,
  type SessionSnapshot,
} from 'sdkwork-drive-pc-core';
import { createDriveOperationsAdminService } from '../services/driveOperationsAdminService';
import type { DriveSpaceAdminView } from '../types/driveOperationsAdminTypes';
import { createSpaceBrowserDataSource } from '../space-browser/spaceBrowserDataSource';
import { createSpaceNodePreviewPort } from '../space-browser/spaceNodePreviewResource';
import { SpaceFileBrowser } from '../space-browser/SpaceFileBrowser';
import type {
  SpaceBrowserActions,
  SpaceBrowserSpace,
  SpaceBrowserUploader,
} from '../space-browser/types';
import { useTranslation } from '../hooks/useTranslation';
import { SECONDARY_BUTTON_CLASS, SELECT_CLASS } from '../utils/uiPrimitives';

interface FilesAdminPageProps {
  backendSdkClient: DriveBackendSdkClient;
  getSession: () => SessionSnapshot;
  /**
   * Space preselection used when an operator arrives from the spaces page.
   * The host remounts the page when this value changes, so the selection is
   * applied once instead of fighting the operator's later edits.
   */
  initialSpaceId?: string;
  /**
   * Optional upload transport. When present the browser shows the upload button
   * and drag-and-drop zone; when absent it stays a pure read model. Drive's own
   * admin console passes its file service uploader, Cloud Router passes the
   * unified `@sdkwork/drive-app-sdk` uploader.
   */
  uploader?: SpaceBrowserUploader;
  /** Optional CRUD transport; unsupported operations stay hidden. */
  actions?: SpaceBrowserActions;
  /**
   * 用户态文件服务：提供空间文件的内容读取通道。
   *
   * 管理平面只下放节点元数据，内容必须由宿主用自己的凭据去读。控制台传入
   * `runtime.services.fileService`；省略时文件节点只打开元数据弹窗。
   */
  previewFileService?: DriveFileService;
}

/** One admin space page; the selector stays usable for tenants with many spaces. */
const SPACE_PAGE_SIZE = 200;
const SPACE_MAX_PAGES = 5;

/**
 * Space-scoped admin file management.
 *
 * The previous page was a tenant-wide flat table with no hierarchy, so a folder
 * row could only open its metadata and never list its children. The data plane
 * now supports the `parent_node_id` / `at_root` filters, and this page routes the
 * operator into drive's space file browser instead of duplicating a second file
 * UI. The page owns the only cross-space concern here: which space is open.
 */
export function FilesAdminPage({
  backendSdkClient,
  getSession,
  initialSpaceId,
  uploader,
  actions,
  previewFileService,
}: FilesAdminPageProps) {
  const { t } = useTranslation();
  const service = useMemo(
    () => createDriveOperationsAdminService({ backendSdkClient, getSession }),
    [backendSdkClient, getSession],
  );
  const dataSource = useMemo(
    () => createSpaceBrowserDataSource({ backendSdkClient }),
    [backendSdkClient],
  );
  const preview = useMemo(
    () => (previewFileService ? createSpaceNodePreviewPort({ fileService: previewFileService }) : undefined),
    [previewFileService],
  );
  const currentUserId = useMemo(() => {
    const session = getSession();
    return session.context?.actorId || session.context?.userId || session.user?.id;
  }, [getSession]);

  const [spaces, setSpaces] = useState<DriveSpaceAdminView[]>([]);
  const [spacesLoading, setSpacesLoading] = useState(true);
  const [spacesError, setSpacesError] = useState(false);
  const [spacesRefreshKey, setSpacesRefreshKey] = useState(0);
  const [selectedSpaceId, setSelectedSpaceId] = useState(initialSpaceId ?? '');

  useEffect(() => {
    if (initialSpaceId) {
      setSelectedSpaceId(initialSpaceId);
    }
  }, [initialSpaceId]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setSpacesLoading(true);
    setSpacesError(false);

    const loadAllSpaces = async (): Promise<DriveSpaceAdminView[]> => {
      const collected: DriveSpaceAdminView[] = [];
      const seen = new Set<string>();
      let pageToken: string | undefined;
      let pageCount = 0;

      do {
        const page = await service.listSpaces({
          pageSize: SPACE_PAGE_SIZE,
          pageToken,
          signal: controller.signal,
        });
        for (const space of page.items) {
          if (!seen.has(space.id)) {
            seen.add(space.id);
            collected.push(space);
          }
        }
        pageToken = page.pageInfo?.nextCursor ?? undefined;
        pageCount += 1;
      } while (pageToken && pageCount < SPACE_MAX_PAGES && active);

      return collected;
    };

    loadAllSpaces()
      .then((collected) => {
        if (!active) {
          return;
        }
        setSpaces(collected);
        // Keep an explicit preselection even when it is outside the loaded
        // catalogue window; otherwise fall back to the first space.
        setSelectedSpaceId((current) => current || collected[0]?.id || '');
      })
      .catch((loadError: unknown) => {
        if (!active || isDriveRequestCancellationError(loadError)) {
          return;
        }
        setSpacesError(true);
      })
      .finally(() => {
        if (active) {
          setSpacesLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [service, spacesRefreshKey]);

  const selectedSpace = useMemo(
    () => spaces.find((space) => space.id === selectedSpaceId),
    [spaces, selectedSpaceId],
  );

  const browserSpace = useMemo<SpaceBrowserSpace | null>(() => {
    if (!selectedSpaceId) {
      return null;
    }
    return {
      id: selectedSpaceId,
      displayName: selectedSpace?.displayName || selectedSpaceId,
      spaceType: selectedSpace?.spaceType,
      ownerSubjectType: selectedSpace?.ownerSubjectType,
      ownerSubjectId: selectedSpace?.ownerSubjectId,
      lifecycleStatus: selectedSpace?.lifecycleStatus,
    };
  }, [selectedSpace, selectedSpaceId]);

  const refreshSpaces = () => setSpacesRefreshKey((current) => current + 1);
  const showSpacePicker = spaces.length > 0 || Boolean(initialSpaceId);

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-neutral-200 bg-white px-4 py-2.5 dark:border-neutral-800 dark:bg-neutral-900">
        <label
          className="text-xs font-semibold text-neutral-600 dark:text-neutral-300"
          htmlFor="files-admin-space-select"
        >
          {t('spaceSelector')}
        </label>
        <select
          aria-label={t('spaceSelector')}
          className={`${SELECT_CLASS} w-auto min-w-[15rem] max-w-full`}
          disabled={spacesLoading || !showSpacePicker}
          id="files-admin-space-select"
          onChange={(event) => setSelectedSpaceId(event.target.value)}
          value={selectedSpaceId}
        >
          {spaces.length === 0 && selectedSpaceId ? (
            <option value={selectedSpaceId}>{selectedSpaceId}</option>
          ) : null}
          {spaces.map((space) => (
            <option key={space.id} value={space.id}>
              {space.displayName || space.id} · {t(`spaceType.${space.spaceType}`)}
            </option>
          ))}
        </select>
        <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
          {t('spaceCount', { count: spaces.length })}
        </span>
        <span className="hidden min-w-0 flex-1 truncate text-xs text-neutral-500 dark:text-neutral-400 sm:block">
          {t('spaceSelectorHint')}
        </span>
        <button
          aria-label={t('refresh')}
          className={SECONDARY_BUTTON_CLASS}
          disabled={spacesLoading}
          onClick={refreshSpaces}
          title={t('refresh')}
          type="button"
        >
          <RefreshCw
            aria-hidden="true"
            className={spacesLoading ? 'animate-spin' : undefined}
            size={15}
          />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {spacesLoading && !browserSpace ? (
          <div
            className="flex h-full items-center justify-center gap-3 text-sm text-neutral-500 dark:text-neutral-400"
            role="status"
          >
            <LoaderCircle aria-hidden="true" className="animate-spin" size={18} />
            {t('loadingSpaces')}
          </div>
        ) : spacesError && spaces.length === 0 && !browserSpace ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-300">
              <HardDrive aria-hidden="true" size={20} />
            </div>
            <p className="text-sm font-medium">{t('spacesLoadFailed')}</p>
            <button className={SECONDARY_BUTTON_CLASS} onClick={refreshSpaces} type="button">
              {t('spaceBrowser.retry')}
            </button>
          </div>
        ) : !browserSpace ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-100 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-500">
              <HardDrive aria-hidden="true" size={20} />
            </div>
            <p className="text-sm font-medium text-neutral-700 dark:text-neutral-200">
              {t('noSpacesTitle')}
            </p>
            <p className="max-w-md text-xs text-neutral-500 dark:text-neutral-400">
              {t('noSpacesDescription')}
            </p>
          </div>
        ) : (
          <SpaceFileBrowser
            className="h-full min-h-0 flex-1"
            dataSource={dataSource}
            actions={actions}
            currentUserId={currentUserId}
            key={browserSpace.id}
            preview={preview}
            space={browserSpace}
            uploader={uploader}
          />
        )}
      </div>
    </div>
  );
}
