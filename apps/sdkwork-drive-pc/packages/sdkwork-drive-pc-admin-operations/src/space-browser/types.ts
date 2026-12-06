/**
 * Public contract of the space-scoped file browser.
 *
 * The component is deliberately transport-agnostic: hosts hand it a
 * `SpaceBrowserDataSource` port, so the same UI can run on the drive backend
 * admin plane (Cloud Router storage center, drive admin console) without the
 * component knowing which SDK or credential chain produced the nodes.
 *
 * Every int64 wire field (`contentLength`, `version`) stays a string. They are
 * never coerced to `number`, because a drive node id or version can exceed
 * `Number.MAX_SAFE_INTEGER` and would then be silently rounded before a later
 * request replays it.
 */

/** Content categories rendered in the browser sidebar. */
export type SpaceBrowserCategory =
  | 'all'
  | 'folder'
  | 'image'
  | 'video'
  | 'audio'
  | 'text'
  | 'document'
  | 'archive'
  | 'binary'
  | 'trash';

export type SpaceBrowserSortField = 'name' | 'modified' | 'size' | 'type' | 'owner';

export type SpaceBrowserSortOrder = 'asc' | 'desc';

export type SpaceBrowserViewMode = 'list' | 'grid';

export type SpaceBrowserNodeType = 'file' | 'folder' | 'shortcut' | 'virtual_reference';

/**
 * Space identity a browser instance is bound to.
 *
 * `displayName` is only a label; `id` is the authoritative space scope. The
 * optional ownership fields are metadata the host already has and are shown in
 * the sidebar without an extra round trip.
 */
export interface SpaceBrowserSpace {
  id: string;
  displayName: string;
  /** Omitted when the host only knows the space id (for example a deep link). */
  spaceType?: string;
  ownerSubjectType?: string;
  ownerSubjectId?: string;
  lifecycleStatus?: string;
}

/** One drive node as projected by the admin metadata plane. */
export interface SpaceBrowserNode {
  id: string;
  spaceId: string;
  spaceName: string;
  spaceType: string;
  parentNodeId?: string | null;
  nodeType: SpaceBrowserNodeType;
  nodeName: string;
  filePath: string;
  fileExtension?: string | null;
  contentType?: string | null;
  contentTypeGroup?: string | null;
  contentLength: string;
  lifecycleStatus: string;
  version: string;
  ownerSubjectType: string;
  ownerSubjectId: string;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * One page request.
 *
 * When `keyword` is set the browser searches the whole space and must omit the
 * parent filters; otherwise it lists direct children of `parentNodeId`, or the
 * space root when `atRoot` is true.
 */
export interface SpaceBrowserListQuery {
  spaceId: string;
  parentNodeId?: string;
  atRoot?: boolean;
  lifecycleStatus?: 'active' | 'trashed' | 'deleted';
  keyword?: string;
  nodeType?: string;
  contentTypeGroup?: string;
  pageSize?: number;
  pageToken?: string;
  signal?: AbortSignal;
}

export interface SpaceBrowserPage {
  items: SpaceBrowserNode[];
  total?: number;
  nextPageToken?: string;
}

/** Transport port the browser depends on. */
export interface SpaceBrowserDataSource {
  listNodes(query: SpaceBrowserListQuery): Promise<SpaceBrowserPage>;
}

export interface SpaceBrowserUploadProgress {
  uploadedBytes: number;
  totalBytes: number;
  /** Integer percentage, 0–100. */
  percent: number;
}

/**
 * One file upload into the open space/folder.
 *
 * The port is intentionally transport-agnostic: the drive app uploader, the
 * Cloud Router unified uploader, or a host-specific admin uploader can all
 * satisfy it. The component never sees upload sessions, object keys, or
 * credentials.
 */
export interface SpaceBrowserUploadRequest {
  spaceId: string;
  parentNodeId?: string;
  file: File;
  signal: AbortSignal;
  onProgress?: (progress: SpaceBrowserUploadProgress) => void;
}

export interface SpaceBrowserUploadResult {
  /** Created node id, when the uploader knows it. */
  nodeId?: string;
}

export interface SpaceBrowserUploader {
  uploadFile(request: SpaceBrowserUploadRequest): Promise<SpaceBrowserUploadResult | void>;
  /** Client-side pre-check before a network round trip. */
  maxFileSizeBytes?: number;
  /** Native input accept value, for example `image/*` or `*`. */
  accept?: string;
  /** Defaults to true. */
  multiple?: boolean;
}

export interface SpaceBrowserNodeActionInput {
  spaceId: string;
  node: SpaceBrowserNode;
}

export interface SpaceBrowserCreateFolderInput {
  spaceId: string;
  parentNodeId?: string;
  name: string;
}

export interface SpaceBrowserRenameInput {
  spaceId: string;
  nodeId: string;
  name: string;
}

export interface SpaceBrowserMoveInput {
  spaceId: string;
  nodeId: string;
  targetParentNodeId?: string;
}

/**
 * Optional file/folder mutation port.
 *
 * Every method is optional so a host can expose exactly the operations its
 * authority allows; the browser renders only the actions it can actually call.
 * The admin backend plane is read-only by design, so hosts normally implement
 * this port over the Drive App API (user-authorized) rather than an admin
 * bypass.
 */
export interface SpaceBrowserActions {
  createFolder?(input: SpaceBrowserCreateFolderInput): Promise<{ id?: string } | void>;
  renameNode?(input: SpaceBrowserRenameInput): Promise<void>;
  moveNode?(input: SpaceBrowserMoveInput): Promise<void>;
  trashNode?(input: SpaceBrowserNodeActionInput): Promise<void>;
  restoreNode?(input: SpaceBrowserNodeActionInput): Promise<void>;
  deleteNodePermanently?(input: SpaceBrowserNodeActionInput): Promise<void>;
  downloadNode?(input: SpaceBrowserNodeActionInput): Promise<void>;
}

/** One ancestor folder of the current location, root excluded. */
export interface SpaceBrowserCrumb {
  id: string;
  name: string;
}

export interface SpaceFileBrowserProps {
  space: SpaceBrowserSpace;
  dataSource: SpaceBrowserDataSource;
  /** Folder trail to open on mount; the host normally starts at the root. */
  initialTrail?: SpaceBrowserCrumb[];
  /** Overrides the built-in metadata dialog for a file node. */
  onOpenFile?: (node: SpaceBrowserNode) => void;
  /**
   * Enables the upload affordance (button + drag-and-drop) when provided.
   * Omit it to render the browser as a pure read model.
   */
  uploader?: SpaceBrowserUploader;
  /** Optional CRUD capabilities; unsupported operations are simply hidden. */
  actions?: SpaceBrowserActions;
  /** Signed-in operator id, enables the "上传者=我" source filter. */
  currentUserId?: string;
  className?: string;
}
