import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleAlert,
  CheckCircle2,
  Download,
  FolderInput,
  FolderOpen,
  Info,
  Inbox,
  Pencil,
  RefreshCw,
  RotateCcw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import type { SpaceBrowserActionItem } from './SpaceBrowserActionMenu';
import type { SpaceBrowserFilterPanelId } from './SpaceBrowserFilterBar';
import { SpaceBrowserHeader } from './SpaceBrowserHeader';
import { SpaceBrowserCard, SpaceBrowserRow } from './SpaceBrowserItems';
import { SpaceBrowserSidebar } from './SpaceBrowserSidebar';
import {
  SpaceBrowserConfirmDialog,
  SpaceBrowserMoveDialog,
  SpaceBrowserTextDialog,
  type SpaceBrowserFolderOption,
} from './SpaceBrowserDialogs';
import { SpaceNodeDetailDialog } from './SpaceNodeDetailDialog';
import { SpaceFilePreviewDialog } from './SpaceFilePreviewDialog';
import type { FilePreviewResource } from 'sdkwork-drive-pc-file-preview';
import { formatSpaceBrowserBytes } from './spaceBrowserFormat';
import type { SpaceFileFilter, SpaceFileTypeKind } from './spaceBrowserFilter';
import {
  DEFAULT_SPACE_FILE_FILTER,
  createSpaceFileFilterMatcher,
  isDefaultSpaceFileFilter,
} from './spaceBrowserFilter';
import { sortSpaceNodes } from './spaceBrowserSort';
import { useSpaceBrowserTranslation } from './useSpaceBrowserTranslation';
import type {
  SpaceBrowserCategory,
  SpaceBrowserCrumb,
  SpaceBrowserNode,
  SpaceBrowserSortField,
  SpaceBrowserSortOrder,
  SpaceBrowserViewMode,
  SpaceFileBrowserProps,
} from './types';
import './spaceBrowser.css';

const PAGE_SIZE = 200;
const SEARCH_DEBOUNCE_MS = 250;
const UPLOAD_TOAST_DURATION_MS = 3500;

type UploadTaskStatus = 'uploading' | 'completed' | 'failed';

interface UploadTask {
  id: string;
  fileName: string;
  sizeBytes: number;
  status: UploadTaskStatus;
  progress: number;
  error?: string;
}

type ActionDialogState =
  | { kind: 'createFolder' }
  | { kind: 'rename'; node: SpaceBrowserNode }
  | { kind: 'move'; nodes: SpaceBrowserNode[] }
  | { kind: 'trash'; nodes: SpaceBrowserNode[] }
  | { kind: 'restore'; nodes: SpaceBrowserNode[] }
  | { kind: 'permanentDelete'; nodes: SpaceBrowserNode[] };

const SIDEBAR_CONTENT_TYPES: ReadonlySet<SpaceFileTypeKind> = new Set([
  'folder',
  'image',
  'video',
  'audio',
  'text',
  'document',
  'archive',
]);

function filterTypeToSidebarCategory(
  type: SpaceFileTypeKind | undefined,
): SpaceBrowserCategory | null {
  if (!type) {
    return 'all';
  }
  if (type === 'other') {
    return 'binary';
  }
  return SIDEBAR_CONTENT_TYPES.has(type) ? (type as SpaceBrowserCategory) : null;
}

function sidebarCategoryToFilterTypes(
  category: SpaceBrowserCategory,
): SpaceFileTypeKind[] {
  if (category === 'all' || category === 'trash') {
    return [];
  }
  if (category === 'binary') {
    return ['other'];
  }
  return [category];
}

function isAbortError(error: unknown): boolean {
  return Boolean(
    error
      && typeof error === 'object'
      && 'name' in error
      && (error as { name?: unknown }).name === 'AbortError',
  );
}

function mergeUniqueNodes(
  current: readonly SpaceBrowserNode[],
  incoming: readonly SpaceBrowserNode[],
): SpaceBrowserNode[] {
  const seen = new Set(current.map((node) => node.id));
  const merged = [...current];
  for (const node of incoming) {
    if (!seen.has(node.id)) {
      seen.add(node.id);
      merged.push(node);
    }
  }
  return merged;
}

/**
 * Space-scoped, read-only file browser.
 *
 * Design contract:
 * - It renders exactly one space. Hosts own space selection and permissions.
 * - It depends on the `SpaceBrowserDataSource` port only, never on an SDK,
 *   router, or app runtime, so drive's admin console and Cloud Router's storage
 *   center can mount the same component.
 * - Folders are navigable; every level is fetched server-side with the space
 *   hierarchy filters, so a large folder never has to be materialized whole.
 * - Upload is opt-in through `SpaceBrowserUploader`; every other mutation
 *   (rename, move, trash) stays outside this governance read model.
 */
export function SpaceFileBrowser({
  space,
  dataSource,
  initialTrail,
  onOpenFile,
  preview,
  uploader,
  actions,
  currentUserId,
  className,
}: SpaceFileBrowserProps) {
  const { t, tf, language } = useSpaceBrowserTranslation();
  const [trashMode, setTrashMode] = useState(false);
  const [filter, setFilter] = useState<SpaceFileFilter>(DEFAULT_SPACE_FILE_FILTER);
  const [openFilterPanel, setOpenFilterPanel] = useState<SpaceBrowserFilterPanelId | null>(null);
  const [keywordDraft, setKeywordDraft] = useState('');
  const [keyword, setKeyword] = useState('');
  const [sortBy, setSortBy] = useState<SpaceBrowserSortField>('name');
  const [sortOrder, setSortOrder] = useState<SpaceBrowserSortOrder>('asc');
  const [viewMode, setViewMode] = useState<SpaceBrowserViewMode>('list');
  const [trail, setTrail] = useState<SpaceBrowserCrumb[]>(initialTrail ?? []);
  const [nodes, setNodes] = useState<SpaceBrowserNode[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedNode, setSelectedNode] = useState<SpaceBrowserNode | null>(null);
  const [previewState, setPreviewState] = useState<{
    node: SpaceBrowserNode;
    resource: FilePreviewResource;
  } | null>(null);
  const [uploadTasks, setUploadTasks] = useState<UploadTask[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [toast, setToast] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | undefined>();
  const [dialog, setDialog] = useState<ActionDialogState | null>(null);
  const [moveFolders, setMoveFolders] = useState<SpaceBrowserFolderOption[]>([]);
  const [moveFoldersLoading, setMoveFoldersLoading] = useState(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadControllersRef = useRef(new Map<string, AbortController>());
  const mountedRef = useRef(true);
  const loadMoreControllerRef = useRef<AbortController | null>(null);
  const dataSourceRef = useRef(dataSource);
  dataSourceRef.current = dataSource;
  const initialTrailRef = useRef(initialTrail);
  initialTrailRef.current = initialTrail;
  const spaceIdRef = useRef(space.id);

  const parentNodeId = trail.length > 0 ? trail[trail.length - 1].id : undefined;
  const parentKey = parentNodeId ?? 'root';
  const searching = keyword.length > 0;
  const listingParentNodeId = trashMode && trail.length === 0 ? undefined : parentNodeId;
  const listingAtRoot = trashMode ? undefined : searching || parentNodeId ? undefined : true;
  const listingLifecycleStatus = trashMode ? ('trashed' as const) : ('active' as const);
  const sidebarCategory = trashMode
    ? 'trash'
    : filterTypeToSidebarCategory(filter.types[0]);
  const uploading = uploadTasks.some((task) => task.status === 'uploading');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      uploadControllersRef.current.forEach((controller) => controller.abort());
      uploadControllersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    if (!toast) {
      return undefined;
    }
    const timer = setTimeout(() => setToast(null), UPLOAD_TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  // A new space is a new navigation root; the host may reuse the same instance.
  useEffect(() => {
    if (spaceIdRef.current === space.id) {
      return;
    }
    spaceIdRef.current = space.id;
    setTrail(initialTrailRef.current ?? []);
    setKeywordDraft('');
    setKeyword('');
    setTrashMode(false);
    setFilter(DEFAULT_SPACE_FILE_FILTER);
    setOpenFilterPanel(null);
    setSortBy('name');
    setSortOrder('asc');
    setSelectedNode(null);
    uploadControllersRef.current.forEach((controller) => controller.abort());
    uploadControllersRef.current.clear();
    setUploadTasks([]);
    setToast(null);
  }, [space.id]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setKeyword(keywordDraft.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [keywordDraft]);

  // A scope change invalidates any in-flight "load more" request.
  useEffect(() => {
    loadMoreControllerRef.current?.abort();
    loadMoreControllerRef.current = null;
    setLoadingMore(false);
  }, [space.id, parentKey, trashMode, keyword, refreshKey]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setError(false);

    Promise.resolve()
      .then(() =>
        dataSourceRef.current.listNodes({
          spaceId: space.id,
          parentNodeId: searching ? undefined : listingParentNodeId,
          atRoot: searching ? undefined : listingAtRoot,
          lifecycleStatus: listingLifecycleStatus,
          keyword: searching ? keyword : undefined,
          pageSize: PAGE_SIZE,
          signal: controller.signal,
        }),
      )
      .then((page) => {
        if (!active) {
          return;
        }
        setNodes(page.items);
        setNextPageToken(page.nextPageToken);
      })
      .catch((loadError: unknown) => {
        if (!active || isAbortError(loadError)) {
          return;
        }
        setError(true);
        setNodes([]);
        setNextPageToken(undefined);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    space.id,
    parentNodeId,
    parentKey,
    searching,
    keyword,
    trashMode,
    refreshKey,
    listingParentNodeId,
    listingAtRoot,
    listingLifecycleStatus,
  ]);

  const filterMatcher = useMemo(
    () => createSpaceFileFilterMatcher(filter, { currentUserId }),
    [currentUserId, filter],
  );
  const filteredNodes = useMemo(
    () => nodes.filter(filterMatcher),
    [filterMatcher, nodes],
  );
  const sortedNodes = useMemo(
    () => sortSpaceNodes(filteredNodes, sortBy, sortOrder),
    [filteredNodes, sortBy, sortOrder],
  );

  const scrollToTop = useCallback(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, []);

  const openFolder = useCallback(
    (node: SpaceBrowserNode) => {
      setKeywordDraft('');
      setKeyword('');
      setSelectedNode(null);
      setTrail((current) => [...current, { id: node.id, name: node.nodeName }]);
      scrollToTop();
    },
    [scrollToTop],
  );

  const activateNode = useCallback(
    (node: SpaceBrowserNode) => {
      if (node.nodeType === 'folder') {
        openFolder(node);
        return;
      }
      if (onOpenFile) {
        onOpenFile(node);
        return;
      }
      // 内置预览优先于元数据弹窗：点一个文件，首先想看的是内容。没有注入内容通道时
      // 仍然退回元数据，管理端因此不会因为缺少预览通道而失去文件详情。
      const resource = preview?.createResource(node) ?? null;
      if (resource) {
        setSelectedNode(null);
        setPreviewState({ node, resource });
        return;
      }
      setSelectedNode(node);
    },
    [onOpenFile, openFolder, preview],
  );

  const navigateRoot = useCallback(() => {
    setKeywordDraft('');
    setKeyword('');
    setTrail([]);
    setSelectedNode(null);
    scrollToTop();
  }, [scrollToTop]);

  const navigateCrumb = useCallback(
    (index: number) => {
      setKeywordDraft('');
      setKeyword('');
      setTrail((current) => current.slice(0, index + 1));
      setSelectedNode(null);
      scrollToTop();
    },
    [scrollToTop],
  );

  const changeCategory = useCallback(
    (nextCategory: SpaceBrowserCategory) => {
      // Trash is a flat, space-wide view: entering or leaving it drops the
      // folder trail and the search so the breadcrumb cannot disagree with the
      // rows the backend is returning.
      if (nextCategory === 'trash' || trashMode) {
        setTrail([]);
        setKeywordDraft('');
        setKeyword('');
      }
      if (nextCategory === 'trash') {
        setTrashMode(true);
        setFilter((current) => ({ ...current, types: [] }));
        return;
      }
      setTrashMode(false);
      setFilter((current) => ({
        ...current,
        types: sidebarCategoryToFilterTypes(nextCategory),
      }));
    },
    [trashMode],
  );

  const changeSort = useCallback((field: SpaceBrowserSortField, order: SpaceBrowserSortOrder) => {
    setSortBy(field);
    setSortOrder(order);
  }, []);

  const clearFilters = useCallback(() => {
    setKeywordDraft('');
    setKeyword('');
    setFilter(DEFAULT_SPACE_FILE_FILTER);
  }, []);

  const refresh = useCallback(() => {
    setRefreshKey((current) => current + 1);
  }, []);

  const loadMore = useCallback(() => {
    if (!nextPageToken || loadingMore) {
      return;
    }
    loadMoreControllerRef.current?.abort();
    const controller = new AbortController();
    loadMoreControllerRef.current = controller;
    setLoadingMore(true);

    Promise.resolve()
      .then(() =>
        dataSourceRef.current.listNodes({
          spaceId: space.id,
          parentNodeId: searching ? undefined : listingParentNodeId,
          atRoot: searching ? undefined : listingAtRoot,
          lifecycleStatus: listingLifecycleStatus,
          keyword: searching ? keyword : undefined,
          pageSize: PAGE_SIZE,
          pageToken: nextPageToken,
          signal: controller.signal,
        }),
      )
      .then((page) => {
        if (controller.signal.aborted) {
          return;
        }
        setNodes((current) => mergeUniqueNodes(current, page.items));
        setNextPageToken(page.nextPageToken);
      })
      .catch((loadError: unknown) => {
        if (!isAbortError(loadError)) {
          setError(true);
        }
      })
      .finally(() => {
        if (loadMoreControllerRef.current === controller) {
          loadMoreControllerRef.current = null;
          setLoadingMore(false);
        }
      });
  }, [
    trashMode,
    keyword,
    loadingMore,
    nextPageToken,
    parentNodeId,
    searching,
    space.id,
    listingParentNodeId,
    listingAtRoot,
    listingLifecycleStatus,
  ]);

  const updateUploadTask = useCallback((taskId: string, patch: Partial<UploadTask>) => {
    if (!mountedRef.current) {
      return;
    }
    setUploadTasks((current) =>
      current.map((task) => (task.id === taskId ? { ...task, ...patch } : task)),
    );
  }, []);

  const uploadFiles = useCallback(
    async (files: File[]) => {
      if (!uploader || files.length === 0) {
        return;
      }
      const targetParentNodeId = parentNodeId;
      const batchKey = Date.now().toString(36);
      const prepared = files.map((file, index) => {
        const taskId = `${batchKey}-${index}`;
        const tooLarge = uploader.maxFileSizeBytes !== undefined
          && file.size > uploader.maxFileSizeBytes;
        const task: UploadTask = {
          id: taskId,
          fileName: file.name || `file-${index + 1}`,
          sizeBytes: file.size,
          status: tooLarge ? 'failed' : 'uploading',
          progress: 0,
          error: tooLarge
            ? t('spaceBrowser.uploadTooLarge', {
                max: formatSpaceBrowserBytes(String(uploader.maxFileSizeBytes)),
              })
            : undefined,
        };
        return { file, task };
      });

      setUploadTasks((current) => [...prepared.map((item) => item.task), ...current]);

      let succeeded = 0;
      let failed = prepared.filter((item) => item.task.status === 'failed').length;

      for (const { file, task } of prepared) {
        if (task.status === 'failed') {
          continue;
        }
        const controller = new AbortController();
        uploadControllersRef.current.set(task.id, controller);
        try {
          await uploader.uploadFile({
            spaceId: space.id,
            parentNodeId: targetParentNodeId,
            file,
            signal: controller.signal,
            onProgress: (progress) => {
              updateUploadTask(task.id, { progress: progress.percent });
            },
          });
          succeeded += 1;
          updateUploadTask(task.id, { status: 'completed', progress: 100, error: undefined });
        } catch (uploadError) {
          failed += 1;
          updateUploadTask(task.id, {
            status: 'failed',
            error: isAbortError(uploadError)
              ? t('spaceBrowser.uploadCancelled')
              : uploadError instanceof Error
                ? uploadError.message
                : t('spaceBrowser.uploadFailed'),
          });
        } finally {
          uploadControllersRef.current.delete(task.id);
        }
      }

      if (!mountedRef.current) {
        return;
      }
      // The operator may switch spaces while a transfer is still unwinding; a
      // refresh or toast for the previous space must not land in the new one.
      if (spaceIdRef.current !== space.id) {
        return;
      }
      if (succeeded > 0) {
        refresh();
      }
      if (succeeded > 0 || failed > 0) {
        setToast({
          kind: failed > 0 ? 'error' : 'success',
          text: failed > 0
            ? t('spaceBrowser.uploadPartialToast', { succeeded, failed })
            : t('spaceBrowser.uploadSuccessToast', { count: succeeded }),
        });
      }
    },
    [parentNodeId, refresh, space.id, t, updateUploadTask, uploader],
  );

  const openFilePicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const clearFinishedUploads = useCallback(() => {
    setUploadTasks((current) => current.filter((task) => task.status === 'uploading'));
  }, []);

  // A different location is a different batch-selection scope; an open dialog
  // must not survive navigation into another folder.
  useEffect(() => {
    setSelectedIds([]);
    setActionError(undefined);
    setDialog(null);
  }, [space.id, parentKey, trashMode, filter, keyword]);

  useEffect(() => {
    setOpenFilterPanel(null);
  }, [space.id, parentKey, trashMode, keyword]);

  useEffect(() => {
    setSelectedIds((current) =>
      current.filter((id) => filteredNodes.some((node) => node.id === id)),
    );
  }, [filteredNodes]);

  const canCreateFolder = Boolean(actions?.createFolder) && !trashMode;
  const canUpload = Boolean(uploader) && !trashMode;
  const selectable = Boolean(
    actions
    && (actions.trashNode
      || actions.restoreNode
      || actions.deleteNodePermanently
      || actions.moveNode),
  );
  const selectedNodes = useMemo(
    () => nodes.filter((node) => selectedIds.includes(node.id)),
    [nodes, selectedIds],
  );

  const openDialog = useCallback((next: ActionDialogState) => {
    setActionError(undefined);
    setDialog(next);
  }, []);

  const closeDialog = useCallback(() => {
    if (!actionBusy) {
      setDialog(null);
      setActionError(undefined);
    }
  }, [actionBusy]);

  const runAction = useCallback(
    async (run: () => Promise<void>) => {
      setActionBusy(true);
      setActionError(undefined);
      try {
        await run();
        if (!mountedRef.current) {
          return;
        }
        setDialog(null);
        setSelectedIds([]);
        setToast({ kind: 'success', text: t('spaceBrowser.actionSucceeded') });
        refresh();
      } catch (actionFailure) {
        if (mountedRef.current) {
          setActionError(
            actionFailure instanceof Error
              ? actionFailure.message
              : t('spaceBrowser.actionFailed'),
          );
        }
      } finally {
        if (mountedRef.current) {
          setActionBusy(false);
        }
      }
    },
    [refresh, t],
  );

  const runQuietAction = useCallback(
    async (run: () => Promise<void>) => {
      try {
        await run();
      } catch (actionFailure) {
        if (mountedRef.current) {
          setToast({
            kind: 'error',
            text: actionFailure instanceof Error
              ? actionFailure.message
              : t('spaceBrowser.actionFailed'),
          });
        }
      }
    },
    [t],
  );

  const confirmTrash = useCallback(() => {
    const trashNode = actions?.trashNode;
    if (dialog?.kind !== 'trash' || !trashNode) {
      return;
    }
    const targets = dialog.nodes;
    void runAction(async () => {
      for (const node of targets) {
        await trashNode({ spaceId: space.id, node });
      }
    });
  }, [actions?.trashNode, dialog, runAction, space.id]);

  const confirmRestore = useCallback(() => {
    const restoreNode = actions?.restoreNode;
    if (dialog?.kind !== 'restore' || !restoreNode) {
      return;
    }
    const targets = dialog.nodes;
    void runAction(async () => {
      for (const node of targets) {
        await restoreNode({ spaceId: space.id, node });
      }
    });
  }, [actions?.restoreNode, dialog, runAction, space.id]);

  const confirmPermanentDelete = useCallback(() => {
    const deleteNode = actions?.deleteNodePermanently;
    if (dialog?.kind !== 'permanentDelete' || !deleteNode) {
      return;
    }
    const targets = dialog.nodes;
    void runAction(async () => {
      for (const node of targets) {
        await deleteNode({ spaceId: space.id, node });
      }
    });
  }, [actions?.deleteNodePermanently, dialog, runAction, space.id]);

  const confirmMove = useCallback(
    (targetParentNodeId: string | undefined) => {
      const moveNode = actions?.moveNode;
      if (dialog?.kind !== 'move' || !moveNode) {
        return;
      }
      const targets = dialog.nodes;
      void runAction(async () => {
        for (const node of targets) {
          await moveNode({ spaceId: space.id, nodeId: node.id, targetParentNodeId });
        }
      });
    },
    [actions?.moveNode, dialog, runAction, space.id],
  );

  const submitCreateFolder = useCallback(
    (name: string) => {
      const createFolder = actions?.createFolder;
      if (!createFolder) {
        return;
      }
      void runAction(async () => {
        await createFolder({ spaceId: space.id, parentNodeId, name });
      });
    },
    [actions?.createFolder, parentNodeId, runAction, space.id],
  );

  const submitRename = useCallback(
    (name: string) => {
      const renameNode = actions?.renameNode;
      if (dialog?.kind !== 'rename' || !renameNode) {
        return;
      }
      void runAction(async () => {
        await renameNode({ spaceId: space.id, nodeId: dialog.node.id, name });
      });
    },
    [actions?.renameNode, dialog, runAction, space.id],
  );

  const openMoveDialog = useCallback(
    async (nodesToMove: SpaceBrowserNode[]) => {
      openDialog({ kind: 'move', nodes: nodesToMove });
      setMoveFolders([]);
      setMoveFoldersLoading(true);
      try {
        const excluded = new Set(nodesToMove.map((node) => node.id));
        const collected = new Map<string, SpaceBrowserFolderOption>();
        let pageToken: string | undefined;
        let pageCount = 0;

        do {
          const page = await dataSourceRef.current.listNodes({
            spaceId: space.id,
            nodeType: 'folder',
            lifecycleStatus: 'active',
            pageSize: PAGE_SIZE,
            pageToken,
          });
          for (const folder of page.items) {
            if (folder.nodeType !== 'folder' || excluded.has(folder.id)) {
              continue;
            }
            const path = folder.filePath || folder.nodeName;
            const isDescendant = nodesToMove.some(
              (node) =>
                node.nodeType === 'folder'
                && path.startsWith(`${node.filePath}/`),
            );
            if (!isDescendant) {
              collected.set(folder.id, {
                id: folder.id,
                name: folder.nodeName,
                path,
              });
            }
          }
          pageToken = page.nextPageToken;
          pageCount += 1;
        } while (pageToken && pageCount < 5 && mountedRef.current);

        if (mountedRef.current) {
          setMoveFolders(
            [...collected.values()].sort((left, right) =>
              left.path.localeCompare(right.path),
            ),
          );
        }
      } catch (loadError) {
        if (mountedRef.current) {
          setActionError(
            loadError instanceof Error
              ? loadError.message
              : t('spaceBrowser.actionFailed'),
          );
        }
      } finally {
        if (mountedRef.current) {
          setMoveFoldersLoading(false);
        }
      }
    },
    [openDialog, space.id, t],
  );

  const buildActionItems = useCallback(
    (node: SpaceBrowserNode): SpaceBrowserActionItem[] => {
      const items: SpaceBrowserActionItem[] = [
        {
          key: 'details',
          label: t('spaceBrowser.detailsAction'),
          icon: Info,
          onSelect: () => setSelectedNode(node),
        },
      ];

      if (trashMode) {
        if (actions?.restoreNode) {
          items.push({
            key: 'restore',
            label: t('spaceBrowser.restoreAction'),
            icon: RotateCcw,
            onSelect: () => openDialog({ kind: 'restore', nodes: [node] }),
          });
        }
        if (actions?.deleteNodePermanently) {
          items.push({
            key: 'permanent-delete',
            label: t('spaceBrowser.permanentDeleteAction'),
            icon: Trash2,
            tone: 'danger',
            onSelect: () => openDialog({ kind: 'permanentDelete', nodes: [node] }),
          });
        }
        return items;
      }

      if (node.nodeType === 'file' && actions?.downloadNode) {
        items.push({
          key: 'download',
          label: t('spaceBrowser.downloadAction'),
          icon: Download,
          onSelect: () => {
            const downloadNode = actions.downloadNode;
            if (downloadNode) {
              void runQuietAction(() => downloadNode({ spaceId: space.id, node }));
            }
          },
        });
      }
      if (actions?.renameNode) {
        items.push({
          key: 'rename',
          label: t('spaceBrowser.renameAction'),
          icon: Pencil,
          onSelect: () => openDialog({ kind: 'rename', node }),
        });
      }
      if (actions?.moveNode) {
        items.push({
          key: 'move',
          label: t('spaceBrowser.moveAction'),
          icon: FolderInput,
          onSelect: () => {
            void openMoveDialog([node]);
          },
        });
      }
      if (actions?.trashNode) {
        items.push({
          key: 'trash',
          label: t('spaceBrowser.deleteAction'),
          icon: Trash2,
          tone: 'danger',
          onSelect: () => openDialog({ kind: 'trash', nodes: [node] }),
        });
      }
      return items;
    },
    [actions, openDialog, openMoveDialog, runQuietAction, space.id, t, trashMode],
  );

  const toggleSelect = useCallback((nodeId: string, selected: boolean) => {
    setSelectedIds((current) =>
      selected
        ? [...new Set([...current, nodeId])]
        : current.filter((id) => id !== nodeId),
    );
  }, []);

  const toggleSelectAll = useCallback(() => {
    setSelectedIds((current) =>
      current.length === sortedNodes.length ? [] : sortedNodes.map((node) => node.id),
    );
  }, [sortedNodes]);

  const contentFilterActive = !isDefaultSpaceFileFilter(filter) || searching;
  const itemCount = loading && nodes.length === 0 ? null : sortedNodes.length;
  const hasMoreItems = Boolean(nextPageToken);
  const stateClassName = className ? ` ${className}` : '';

  return (
    <div className={`sdwb-shell${stateClassName}`} data-testid="space-file-browser">
      <SpaceBrowserSidebar
        canUpload={canUpload}
        category={sidebarCategory}
        onCategoryChange={changeCategory}
        space={space}
      />

      <div className="sdwb-main">
        <SpaceBrowserHeader
          itemCount={itemCount}
          keyword={keywordDraft}
          onKeywordChange={(value) => {
            setKeywordDraft(value);
            if (value === '') {
              setKeyword('');
            }
          }}
          onNavigateCrumb={navigateCrumb}
          onNavigateRoot={navigateRoot}
          onRefresh={refresh}
          onSortChange={changeSort}
          onViewModeChange={setViewMode}
          onUpload={openFilePicker}
          refreshing={loading}
          canCreateFolder={canCreateFolder}
          canUpload={canUpload}
          currentUserId={currentUserId}
          creatingFolder={actionBusy && dialog?.kind === 'createFolder'}
          filter={filter}
          hasMoreItems={hasMoreItems}
          onFilterChange={setFilter}
          onCreateFolder={() => openDialog({ kind: 'createFolder' })}
          onOpenFilterPanelChange={setOpenFilterPanel}
          openFilterPanel={openFilterPanel}
          searching={searching}
          sortBy={sortBy}
          sortOrder={sortOrder}
          space={space}
          trashMode={trashMode}
          trail={trail}
          uploading={uploading}
          viewMode={viewMode}
        />

        {selectedIds.length > 0 ? (
          <div className="sdwb-batchbar" role="region" aria-label={t('spaceBrowser.selectedCount', { count: selectedIds.length })}>
            <span className="sdwb-batchbar__count">
              {t('spaceBrowser.selectedCount', { count: selectedIds.length })}
            </span>
            <div className="sdwb-batchbar__actions">
              {trashMode ? (
                <>
                  {actions?.restoreNode ? (
                    <button
                      className="sdwb-button"
                      onClick={() => openDialog({ kind: 'restore', nodes: selectedNodes })}
                      type="button"
                    >
                      <RotateCcw aria-hidden="true" size={14} />
                      {t('spaceBrowser.batchRestoreAction')}
                    </button>
                  ) : null}
                  {actions?.deleteNodePermanently ? (
                    <button
                      className="sdwb-button sdwb-button--danger"
                      onClick={() => openDialog({ kind: 'permanentDelete', nodes: selectedNodes })}
                      type="button"
                    >
                      <Trash2 aria-hidden="true" size={14} />
                      {t('spaceBrowser.batchPermanentDeleteAction')}
                    </button>
                  ) : null}
                </>
              ) : (
                <>
                  {actions?.moveNode ? (
                    <button
                      className="sdwb-button"
                      onClick={() => void openMoveDialog(selectedNodes)}
                      type="button"
                    >
                      <FolderInput aria-hidden="true" size={14} />
                      {t('spaceBrowser.moveAction')}
                    </button>
                  ) : null}
                  {actions?.trashNode ? (
                    <button
                      className="sdwb-button sdwb-button--danger"
                      onClick={() => openDialog({ kind: 'trash', nodes: selectedNodes })}
                      type="button"
                    >
                      <Trash2 aria-hidden="true" size={14} />
                      {t('spaceBrowser.batchDeleteAction')}
                    </button>
                  ) : null}
                </>
              )}
              <button
                className="sdwb-uploads__text-button"
                onClick={() => setSelectedIds([])}
                type="button"
              >
                {t('spaceBrowser.clearSelection')}
              </button>
            </div>
          </div>
        ) : null}

        <div
          className="sdwb-body"
          onDragEnter={(event) => {
            if (!canUpload || !event.dataTransfer.types.includes('Files')) {
              return;
            }
            event.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={(event) => {
            if (!canUpload) {
              return;
            }
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setDragActive(false);
            }
          }}
          onDragOver={(event) => {
            if (!canUpload) {
              return;
            }
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
          }}
          onDrop={(event) => {
            if (!canUpload) {
              return;
            }
            event.preventDefault();
            setDragActive(false);
            const files = Array.from(event.dataTransfer.files);
            void uploadFiles(files);
          }}
          ref={bodyRef}
        >
          {canUpload ? (
            <input
              accept={uploader?.accept}
              className="sdwb-file-input"
              multiple={uploader?.multiple !== false}
              onChange={(event) => {
                const files = event.target.files ? Array.from(event.target.files) : [];
                event.target.value = '';
                void uploadFiles(files);
              }}
              ref={fileInputRef}
              type="file"
            />
          ) : null}

          {dragActive ? (
            <div className="sdwb-drop-overlay" role="presentation">
              <span className="sdwb-drop-overlay__icon">
                <UploadCloud aria-hidden="true" size={28} />
              </span>
              <p className="sdwb-drop-overlay__title">{t('spaceBrowser.uploadDropTitle')}</p>
              <p className="sdwb-drop-overlay__hint">{t('spaceBrowser.uploadDropHint')}</p>
            </div>
          ) : null}

          {loading ? (
            <div className="sdwb-state" role="status">
              <div className="sdwb-spinner" />
              <p>{t('spaceBrowser.loading')}</p>
            </div>
          ) : error ? (
            <div className="sdwb-state sdwb-state--error" role="alert">
              <span className="sdwb-state__icon">
                <CircleAlert aria-hidden="true" size={24} />
              </span>
              <p>{t('spaceBrowser.loadFailed')}</p>
              <button className="sdwb-button sdwb-button--primary" onClick={refresh} type="button">
                <RefreshCw aria-hidden="true" size={14} />
                {t('spaceBrowser.retry')}
              </button>
            </div>
          ) : sortedNodes.length === 0 ? (
            <div className="sdwb-state">
              <span className="sdwb-state__icon">
                {contentFilterActive ? (
                  <Inbox aria-hidden="true" size={26} />
                ) : trashMode ? (
                  <Trash2 aria-hidden="true" size={26} />
                ) : (
                  <FolderOpen aria-hidden="true" size={26} />
                )}
              </span>
              <p className="sdwb-state__title">
                {contentFilterActive
                  ? tf('filters.noResultsTitle')
                  : trashMode
                    ? t('spaceBrowser.emptyTrashTitle')
                    : t('spaceBrowser.emptyFolderTitle')}
              </p>
              <p className="sdwb-state__description">
                {contentFilterActive
                  ? tf('filters.noResultsSub')
                  : trashMode
                    ? t('spaceBrowser.emptyTrashDescription')
                    : t('spaceBrowser.emptyFolderDescription')}
              </p>
              {contentFilterActive ? (
                <div className="sdwb-state__actions">
                  <button
                    className="sdwb-button"
                    onClick={() => setOpenFilterPanel('types')}
                    type="button"
                  >
                    {tf('filters.adjustFilters')}
                  </button>
                  <button className="sdwb-button sdwb-button--primary" onClick={clearFilters} type="button">
                    {tf('filters.clearFilters')}
                  </button>
                </div>
              ) : null}
            </div>
          ) : viewMode === 'list' ? (
            <div
              aria-label={t('spaceBrowser.filesTableLabel')}
              className={`sdwb-list${selectable ? ' has-selection' : ''}`}
              role="table"
            >
              <div className={`sdwb-list__head${selectable ? ' has-selection' : ''}`} role="row">
                {selectable ? (
                  <span className="sdwb-row__select" role="columnheader">
                    <input
                      aria-label={t('spaceBrowser.selectAll')}
                      checked={sortedNodes.length > 0 && selectedIds.length === sortedNodes.length}
                      onChange={toggleSelectAll}
                      type="checkbox"
                    />
                  </span>
                ) : null}
                <span role="columnheader">{t('spaceBrowser.colName')}</span>
                <span role="columnheader">{t('spaceBrowser.colType')}</span>
                <span className="sdwb-align-end" role="columnheader">{t('spaceBrowser.colSize')}</span>
                <span className="sdwb-col-owner" role="columnheader">{t('spaceBrowser.colOwner')}</span>
                <span className="sdwb-col-modified" role="columnheader">{t('spaceBrowser.colModified')}</span>
                <span className="sdwb-align-end" role="columnheader">{t('spaceBrowser.colActions')}</span>
              </div>
              <div className="sdwb-list__body" role="rowgroup">
                {sortedNodes.map((node) => (
                  <SpaceBrowserRow
                    actionItems={buildActionItems(node)}
                    isSelected={selectedIds.includes(node.id)}
                    key={node.id}
                    language={language}
                    node={node}
                    onActivate={activateNode}
                    onToggleSelect={toggleSelect}
                    selectable={selectable}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div aria-label={t('spaceBrowser.filesGridLabel')} className="sdwb-grid" role="list">
              {sortedNodes.map((node) => (
                <SpaceBrowserCard
                  actionItems={buildActionItems(node)}
                  isSelected={selectedIds.includes(node.id)}
                  key={node.id}
                  language={language}
                  node={node}
                  onActivate={activateNode}
                  onToggleSelect={toggleSelect}
                  selectable={selectable}
                />
              ))}
            </div>
          )}

          {!loading && !error && sortedNodes.length > 0 ? (
            <div className="sdwb-footer">
              {contentFilterActive && !nextPageToken ? (
                <span className="sdwb-footer__hint">
                  {tf('filters.allFiltered', { count: sortedNodes.length })}
                </span>
              ) : nextPageToken ? (
                <>
                  {contentFilterActive ? (
                    <span className="sdwb-footer__hint">
                      {tf('filters.scanPartial', { count: sortedNodes.length })}
                    </span>
                  ) : null}
                  <button
                    className="sdwb-button"
                    disabled={loadingMore}
                    onClick={loadMore}
                    type="button"
                  >
                    {loadingMore
                      ? t('spaceBrowser.loadingMore')
                      : contentFilterActive
                        ? tf('filters.loadMoreToFilter')
                        : t('spaceBrowser.loadMore')}
                  </button>
                </>
              ) : (
                <span className="sdwb-footer__hint">
                  {t('spaceBrowser.loadedAll', { count: sortedNodes.length })}
                </span>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {uploadTasks.length > 0 ? (
        <section
          aria-label={t('spaceBrowser.uploadQueueTitle')}
          className="sdwb-uploads"
        >
          <div className="sdwb-uploads__header">
            <span>{t('spaceBrowser.uploadQueueTitle')}</span>
            <div className="sdwb-uploads__actions">
              <button
                className="sdwb-uploads__text-button"
                disabled={uploading}
                onClick={clearFinishedUploads}
                type="button"
              >
                {t('spaceBrowser.clearFinishedUploads')}
              </button>
              <button
                aria-label={t('spaceBrowser.dismissUploadQueue')}
                className="sdwb-icon-button"
                disabled={uploading}
                onClick={() => setUploadTasks([])}
                type="button"
              >
                <X aria-hidden="true" size={14} />
              </button>
            </div>
          </div>
          <ul className="sdwb-uploads__list">
            {uploadTasks.map((task) => (
              <li className={`sdwb-upload-task is-${task.status}`} key={task.id}>
                <div className="sdwb-upload-task__row">
                  <span className="sdwb-upload-task__name" title={task.fileName}>
                    {task.fileName}
                  </span>
                  <span className="sdwb-upload-task__status">
                    {task.status === 'uploading'
                      ? `${task.progress}%`
                      : task.status === 'completed'
                        ? t('spaceBrowser.uploadCompleted')
                        : t('spaceBrowser.uploadFailed')}
                  </span>
                </div>
                <div className="sdwb-upload-task__progress">
                  <span style={{ width: `${Math.min(100, Math.max(0, task.progress))}%` }} />
                </div>
                <div className="sdwb-upload-task__meta">
                  <span>{formatSpaceBrowserBytes(String(task.sizeBytes))}</span>
                  {task.error ? (
                    <span className="sdwb-upload-task__error" title={task.error}>
                      {task.error}
                    </span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {dialog?.kind === 'createFolder' ? (
        <SpaceBrowserTextDialog
          busy={actionBusy}
          confirmLabel={t('spaceBrowser.createFolderConfirm')}
          error={actionError}
          initialValue={t('spaceBrowser.createFolderAction')}
          label={t('spaceBrowser.createFolderNameLabel')}
          onClose={closeDialog}
          onConfirm={submitCreateFolder}
          placeholder={t('spaceBrowser.createFolderPlaceholder')}
          title={t('spaceBrowser.createFolderTitle')}
        />
      ) : null}

      {dialog?.kind === 'rename' ? (
        <SpaceBrowserTextDialog
          busy={actionBusy}
          confirmLabel={t('spaceBrowser.renameConfirm')}
          error={actionError}
          initialValue={dialog.node.nodeName}
          label={t('spaceBrowser.renameNameLabel')}
          onClose={closeDialog}
          onConfirm={submitRename}
          placeholder={t('spaceBrowser.renamePlaceholder')}
          title={t('spaceBrowser.renameTitle')}
        />
      ) : null}

      {dialog?.kind === 'move' ? (
        <SpaceBrowserMoveDialog
          busy={actionBusy}
          confirmLabel={t('spaceBrowser.moveConfirm')}
          error={actionError}
          folders={moveFolders}
          loading={moveFoldersLoading}
          onClose={closeDialog}
          onConfirm={confirmMove}
        />
      ) : null}

      {dialog?.kind === 'trash' ? (
        <SpaceBrowserConfirmDialog
          busy={actionBusy}
          confirmLabel={
            dialog.nodes.length === 1
              ? t('spaceBrowser.deleteConfirm')
              : t('spaceBrowser.batchDeleteAction')
          }
          description={
            dialog.nodes.length === 1
              ? t('spaceBrowser.deleteDescription', { name: dialog.nodes[0].nodeName })
              : t('spaceBrowser.batchDeleteDescription', { count: dialog.nodes.length })
          }
          error={actionError}
          onClose={closeDialog}
          onConfirm={confirmTrash}
          title={
            dialog.nodes.length === 1
              ? t('spaceBrowser.deleteTitle')
              : t('spaceBrowser.batchDeleteTitle')
          }
          tone="danger"
        />
      ) : null}

      {dialog?.kind === 'restore' ? (
        <SpaceBrowserConfirmDialog
          busy={actionBusy}
          confirmLabel={
            dialog.nodes.length === 1
              ? t('spaceBrowser.restoreConfirm')
              : t('spaceBrowser.batchRestoreAction')
          }
          description={
            dialog.nodes.length === 1
              ? t('spaceBrowser.restoreDescription', { name: dialog.nodes[0].nodeName })
              : t('spaceBrowser.batchRestoreDescription', { count: dialog.nodes.length })
          }
          error={actionError}
          onClose={closeDialog}
          onConfirm={confirmRestore}
          title={t('spaceBrowser.restoreTitle')}
        />
      ) : null}

      {dialog?.kind === 'permanentDelete' ? (
        <SpaceBrowserConfirmDialog
          busy={actionBusy}
          confirmLabel={
            dialog.nodes.length === 1
              ? t('spaceBrowser.permanentDeleteConfirm')
              : t('spaceBrowser.batchPermanentDeleteAction')
          }
          description={
            dialog.nodes.length === 1
              ? t('spaceBrowser.permanentDeleteDescription', { name: dialog.nodes[0].nodeName })
              : t('spaceBrowser.batchPermanentDeleteDescription', { count: dialog.nodes.length })
          }
          error={actionError}
          onClose={closeDialog}
          onConfirm={confirmPermanentDelete}
          title={t('spaceBrowser.permanentDeleteTitle')}
          tone="danger"
        />
      ) : null}

      {toast ? (
        <div
          className={`sdwb-toast is-${toast.kind}`}
          role="status"
        >
          {toast.kind === 'success' ? (
            <CheckCircle2 aria-hidden="true" size={16} />
          ) : (
            <CircleAlert aria-hidden="true" size={16} />
          )}
          <span>{toast.text}</span>
        </div>
      ) : null}

      {selectedNode ? (
        <SpaceNodeDetailDialog
          language={language}
          node={selectedNode}
          onClose={() => setSelectedNode(null)}
          space={space}
        />
      ) : null}

      {previewState ? (
        <SpaceFilePreviewDialog
          labels={preview?.labels}
          node={previewState.node}
          onClose={() => setPreviewState(null)}
          resource={previewState.resource}
        />
      ) : null}
    </div>
  );
}
