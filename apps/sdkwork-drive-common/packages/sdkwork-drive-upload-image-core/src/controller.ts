import { resolveDriveUploadImageConstraints, validateDriveUploadImageFile } from "./validation";
import {
  DRIVE_UPLOAD_IMAGE_DEFAULT_ACCEPT,
  DRIVE_UPLOAD_IMAGE_DEFAULT_MAX_BYTES,
  type DriveUploadImageFileConstraints,
  type DriveUploadImageFileLike,
  type DriveUploadImageRejectionCode,
  type DriveUploadImageService,
  type DriveUploadImageValue,
} from "./types";
import { DriveUploadImageError } from "./types";
import { toDriveUploadImageFailure } from "./value";

/**
 * Framework-agnostic upload state machine shared by every platform shell.
 * React shells bind it with `useSyncExternalStore`; the mini-program shell
 * mirrors snapshots into `setData`; the Flutter shell mirrors it in a
 * `ChangeNotifier`. The controller never sees the SDK client and never
 * composes upload intent — it only drives the injected service.
 */

export type DriveUploadImageItemStatus =
  | "pending"
  | "uploading"
  | "uploaded"
  | "error"
  | "rejected";

export interface DriveUploadImageItem {
  id: string;
  status: DriveUploadImageItemStatus;
  fileName: string;
  sizeBytes: number;
  contentType: string | null;
  /** 0..100 while `uploading`; `null` otherwise. */
  progressPercent: number | null;
  /** Transient display URL: local object URL or resolved Drive preview. */
  previewUrl: string | null;
  value: DriveUploadImageValue | null;
  rejectionCode: DriveUploadImageRejectionCode | null;
  errorMessage: string | null;
}

export interface DriveUploadImageSnapshot {
  items: readonly DriveUploadImageItem[];
  values: readonly DriveUploadImageValue[];
  isUploading: boolean;
  hasPending: boolean;
}

/** Local preview adapter; hosts without object URLs pass `null`. */
export interface DriveUploadImagePreviewUrlAdapter {
  createObjectUrl(file: DriveUploadImageFileLike): string | null;
  revokeObjectUrl(url: string): void;
}

const nullPreviewUrlAdapter: DriveUploadImagePreviewUrlAdapter = {
  createObjectUrl: () => null,
  revokeObjectUrl: () => undefined,
};

function defaultPreviewUrlAdapter(): DriveUploadImagePreviewUrlAdapter {
  const urlLike = globalThis as {
    URL?: {
      createObjectURL?: (source: unknown) => string;
      revokeObjectURL?: (url: string) => void;
    };
  };
  const url = urlLike.URL;
  if (
    url !== undefined &&
    typeof url.createObjectURL === "function" &&
    typeof url.revokeObjectURL === "function"
  ) {
    return {
      createObjectUrl: (file) => url.createObjectURL?.(file) ?? null,
      revokeObjectUrl: (target) => url.revokeObjectURL?.(target),
    };
  }
  return nullPreviewUrlAdapter;
}

export interface DriveUploadImageControllerOptions extends DriveUploadImageFileConstraints {
  service: DriveUploadImageService;
  /** Maximum admitted images; `1` renders the single-field shells. */
  maxFiles?: number | undefined;
  /** Single-field mode: picking again replaces the stored image. */
  replaceOnMax?: boolean | undefined;
  /**
   * Supplies the entity anchor at upload time. Returning `null`/`undefined`
   * defers the upload until `uploadPending` carries one — the
   * persist-first-then-upload flow (`DRIVE_SPEC.md` §18.3).
   */
  resolveAppResourceId?: (() => string | null | undefined) | undefined;
  previewUrls?: DriveUploadImagePreviewUrlAdapter | null | undefined;
  onUploaded?: ((values: readonly DriveUploadImageValue[]) => void) | undefined;
  onRejected?:
    | ((rejection: { item: DriveUploadImageItem; code: DriveUploadImageRejectionCode }) => void)
    | undefined;
  onFailed?:
    | ((failure: { item: DriveUploadImageItem; error: DriveUploadImageError }) => void)
    | undefined;
}

interface InternalItem extends DriveUploadImageItem {
  file: DriveUploadImageFileLike | null;
  abort: AbortController | null;
  /** A local pick owns its blob until replaced; a preview read never owns a pick's blob. */
  previewLease: number;
  ownsPreviewUrl: boolean;
}

interface QueuedUpload {
  itemId: string;
  appResourceId: string | null;
  resolve: (values: readonly DriveUploadImageValue[]) => void;
  reject: (error: DriveUploadImageError) => void;
  itemIds: readonly string[];
}

/**
 * Sequential upload queue: one image in flight per controller keeps progress
 * readable and makes state trivially reproducible across platforms.
 */
export class DriveUploadImageController {
  private readonly service: DriveUploadImageService;
  private readonly maxFiles: number;
  private readonly replaceOnMax: boolean;
  private readonly accept: readonly string[];
  private readonly maxSizeBytes: number;
  private readonly resolveAppResourceId: (() => string | null | undefined) | undefined;
  private readonly previewUrls: DriveUploadImagePreviewUrlAdapter;
  private readonly onUploaded: ((values: readonly DriveUploadImageValue[]) => void) | undefined;
  private readonly onRejected:
    | ((rejection: { item: DriveUploadImageItem; code: DriveUploadImageRejectionCode }) => void)
    | undefined;
  private readonly onFailed:
    | ((failure: { item: DriveUploadImageItem; error: DriveUploadImageError }) => void)
    | undefined;

  private readonly listeners = new Set<() => void>();
  private readonly items: InternalItem[] = [];
  private readonly queue: QueuedUpload[] = [];
  // Preview keys are Drive values; a hydrated external URL can never alias a new pick's Drive URI.
  private readonly resolvedPreviews = new Map<string, { previewUrl: string; ownsObjectUrl: boolean }>();
  private readonly inflightPreviews = new Map<string, AbortSignal>();
  private readonly previewControllers: AbortController[] = [];
  private previewGeneration = 0;
  private nextPreviewLease = 1;
  private snapshot: DriveUploadImageSnapshot;
  private nextItemId = 1;
  private draining = false;
  private destroyed = false;
  /** Entity anchor of the last accepted upload; the retry fallback. */
  private lastAnchor: string | null = null;

  constructor(options: DriveUploadImageControllerOptions) {
    this.service = options.service;
    this.maxFiles = Math.max(1, Math.trunc(options.maxFiles ?? 1));
    this.replaceOnMax = options.replaceOnMax ?? this.maxFiles === 1;
    this.accept = options.accept ?? DRIVE_UPLOAD_IMAGE_DEFAULT_ACCEPT;
    this.maxSizeBytes = options.maxSizeBytes ?? DRIVE_UPLOAD_IMAGE_DEFAULT_MAX_BYTES;
    this.resolveAppResourceId = options.resolveAppResourceId;
    this.previewUrls =
      options.previewUrls === undefined
        ? defaultPreviewUrlAdapter()
        : options.previewUrls === null
          ? nullPreviewUrlAdapter
          : options.previewUrls;
    this.onUploaded = options.onUploaded;
    this.onRejected = options.onRejected;
    this.onFailed = options.onFailed;
    this.snapshot = this.buildSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): DriveUploadImageSnapshot => {
    return this.snapshot;
  };

  getValues(): readonly DriveUploadImageValue[] {
    return this.snapshot.values;
  }

  /**
   * Reconciles externally-owned values (form load, parent reset). Identical
   * uri sequences are ignored so the parent's `onChange` round-trip does not
   * drop transient previews or re-fetch them. Does not fire `onUploaded`.
   */
  setValues(values: readonly DriveUploadImageValue[] | null | undefined): void {
    this.assertAlive();
    const incoming = values ?? [];
    const current = this.items.filter((item) => item.status === "uploaded");
    const active = this.items.filter((item) => item.status === "pending" || item.status === "uploading");
    // While a new pick is active, a parent still holding the prior persisted
    // value is not a request to cancel it. The form's real external updates
    // can be sent again after the selection settles.
    const unchanged = active.length === 0 && incoming.length === current.length &&
      incoming.every((value, index) => value.uri === current[index]?.value?.uri);
    if (unchanged || active.length > 0) return;
    // Never turn a controlled prop reset into a second persisted-looking item.
    // Clone the old snapshot before dropping items that own preview leases.
    this.cancelPreviews();
    for (const item of [...this.items]) this.dropItem(item.id, { notify: false });
    for (const value of incoming) {
      const drive = value.metadata?.drive;
      const originalLength = drive?.contentLength;
      const contentLength = typeof originalLength === "string" ? Number(originalLength) : NaN;
      this.items.push({
        id: `image-${this.nextItemId}`,
        status: "uploaded",
        fileName: this.fileNameOf(value),
        sizeBytes: Number.isSafeInteger(contentLength) && contentLength >= 0 ? contentLength : 0,
        contentType: drive?.contentType ?? null,
        progressPercent: null,
        previewUrl: this.transientPreviewOf(value),
        value,
        rejectionCode: null,
        errorMessage: null,
        file: null,
        abort: null,
        previewLease: this.nextPreviewLease++,
        ownsPreviewUrl: false,
      });
      this.nextItemId += 1;
    }
    if (this.hasRenderableItems()) this.publish();
    void this.resolveMissingPreviews();
  }

  private hasRenderableItems(): boolean {
    return this.items.some((item) => item.status !== "rejected" || item.file !== null || item.errorMessage !== null);
  }

  /**
   * Admits picked files: validates each, keeps admissible ones as pending
   * items with a local preview, and starts uploads for those that already
   * have an entity anchor.
   */
  async addFiles(files: readonly DriveUploadImageFileLike[]): Promise<void> {
    this.assertAlive();
    const admitted: InternalItem[] = [];
    for (const file of files) {
      const rejectionCode = validateDriveUploadImageFile(file, {
        accept: this.accept,
        maxSizeBytes: this.maxSizeBytes,
      });
      if (rejectionCode !== null) {
        const rejected = this.pushRejectedItem(file, rejectionCode);
        this.onRejected?.({ item: rejected, code: rejectionCode });
        continue;
      }
      if (this.replaceOnMax && this.maxFiles === 1) {
        for (const item of [...this.items]) {
          if (
            item.status === "uploaded" ||
            item.status === "pending" ||
            item.status === "uploading" ||
            item.status === "error"
          ) {
            this.dropItem(item.id, { notify: false });
          }
        }
      } else {
        const occupied = this.items.filter(
          (item) => item.status !== "rejected",
        ).length;
        if (occupied >= this.maxFiles) {
          const rejected = this.pushRejectedItem(file, "too-many-files");
          this.onRejected?.({ item: rejected, code: "too-many-files" });
          continue;
        }
      }
      const previewUrl = files.length === 1 ? this.previewUrls.createObjectUrl(file) : null;
      const item: InternalItem = {
        id: `image-${this.nextItemId}`,
        status: "pending",
        fileName: file.name ?? "image",
        sizeBytes: file.size,
        contentType: file.type ?? null,
        progressPercent: null,
        previewUrl,
        value: null,
        rejectionCode: null,
        errorMessage: null,
        file,
        abort: null,
        previewLease: this.nextPreviewLease++,
        ownsPreviewUrl: previewUrl !== null,
      };
      this.nextItemId += 1;
      this.items.push(item);
      admitted.push(item);
    }
    this.publish();
    if (admitted.length > 0) {
      await this.startEligibleUploads();
    }
  }

  /**
   * Uploads every pending item with the given entity anchor (or the bound
   * resolver) and resolves with the full uploaded value set — the
   * persist-first flow calls this after the entity exists.
   */
  uploadPending(
    context: { appResourceId?: string | null } = {},
    itemId: string | null = null,
  ): Promise<readonly DriveUploadImageValue[]> {
    this.assertAlive();
    return new Promise((resolve, reject) => {
      this.queue.push({
        itemId: itemId ?? "",
        appResourceId: context.appResourceId ?? null,
        resolve,
        reject,
        itemIds: itemId !== null
          ? [itemId]
          : this.items.filter((item) => item.status === "pending").map((item) => item.id),
      });
      void this.drain();
    });
  }

  retryItem(itemId: string): Promise<readonly DriveUploadImageValue[]> {
    this.assertAlive();
    const item = this.items.find((candidate) => candidate.id === itemId);
    if (item === undefined || item.status !== "error") {
      return Promise.resolve(this.getValues());
    }
    item.status = "pending";
    item.errorMessage = null;
    item.progressPercent = null;
    this.publish();
    return this.uploadPending({}, itemId);
  }

  /** Removes any item (uploaded, pending, rejected, or failed). */
  removeItem(itemId: string): void {
    this.assertAlive();
    this.dropItem(itemId, { notify: true });
  }

  clear(): void {
    if (this.destroyed) {
      // destroy() already emptied items and reset the snapshot, so clearing a
      // destroyed controller is a no-op. React StrictMode remounts cleanup
      // effects after unmount destroyed the controller, and a throw here
      // would escape the effect and tear down the whole tree.
      return;
    }
    this.cancelPreviews();
    for (const item of [...this.items]) {
      this.dropItem(item.id, { notify: false });
    }
    this.publish();
  }

  /** Aborts in-flight uploads and releases every transient preview URL. */
  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.cancelPreviews();
    for (const item of this.items) {
      item.abort?.abort();
      this.revokePreview(item);
    }
    for (const item of this.items) this.revokePreview(item);
    this.items.length = 0;
    for (const entry of this.queue) {
      entry.reject(new DriveUploadImageError("controller-destroyed", "Controller destroyed."));
    }
    this.queue.length = 0;
    this.listeners.clear();
    const items = this.items.map((item) => ({ ...item }));
    const values = items.filter((item) => item.status === "uploaded" && item.value !== null).flatMap((item) => item.value ? [item.value] : []);
    this.snapshot = { items, values, isUploading: items.some((item) => item.status === "uploading"), hasPending: items.some((item) => item.status === "pending") };
  }

  // A discard or external value reset also stops externally-owned hydration.
  // Keep pending file uploads intact; the identity check in uploadOnce owns those.
  private cancelPreviews(): void {
    this.previewGeneration += 1;
    this.inflightPreviews.clear();
    for (const controller of this.previewControllers.splice(0)) controller.abort();
  }

  private assertAlive(): void {
    if (this.destroyed) {
      throw new DriveUploadImageError(
        "controller-destroyed",
        "This controller has been destroyed.",
      );
    }
  }

  private pushRejectedItem(
    file: DriveUploadImageFileLike,
    code: DriveUploadImageRejectionCode,
  ): InternalItem {
    const item: InternalItem = {
      id: `image-${this.nextItemId}`,
      status: "rejected",
      fileName: file.name ?? "image",
      sizeBytes: file.size,
      contentType: file.type ?? null,
      progressPercent: null,
      previewUrl: null,
      value: null,
      rejectionCode: code,
      errorMessage: null,
      file: null,
      abort: null,
      previewLease: this.nextPreviewLease++,
      ownsPreviewUrl: false,
    };
    this.nextItemId += 1;
    this.items.push(item);
    this.publish();
    return item;
  }

  private async startEligibleUploads(): Promise<void> {
    const anchor = this.resolveAppResourceId?.() ?? null;
    if (anchor === null) {
      return;
    }
    await this.uploadPending({ appResourceId: anchor });
  }

  private async drain(): Promise<void> {
    if (this.draining || this.destroyed) {
      return;
    }
    this.draining = true;
    try {
      while (this.queue.length > 0) {
        const entry = this.queue.shift();
        if (entry === undefined) {
          break;
        }
        try {
          const values = await this.uploadOnce(
            entry.appResourceId,
            entry.itemId === "" ? null : entry.itemId,
            entry.itemIds,
          );
          entry.resolve(values);
        } catch (error) {
          entry.reject(
            error instanceof DriveUploadImageError
              ? error
              : toDriveUploadImageFailure(error),
          );
        }
      }
    } finally {
      this.draining = false;
      if (this.queue.length > 0 && !this.destroyed) {
        // A turn can yield a replacement after an already-owned transfer. Do
        // not strand the replacement's separately queued request.
        void this.drain();
      }
    }
  }

  private async uploadOnce(
    appResourceId: string | null,
    retryItemId: string | null,
    itemIds: readonly string[],
  ): Promise<readonly DriveUploadImageValue[]> {
    const queueAnchor = retryItemId === null ? appResourceId : null;
    const anchor =
      queueAnchor ?? this.resolveAppResourceId?.() ?? this.lastAnchor ?? null;
    // Retrying one failed pick must not upload other parked picks to the
    // retry anchor or duplicate them when the host later flushes the form.
    if (anchor === null || anchor.trim() === "") {
      return this.getValues();
    }
    this.lastAnchor = anchor;
    let uploadsInFlight = 0;
    let interrupted = false;
    for (const item of [...this.items]) {
      if (this.destroyed) {
        break;
      }
      if (uploadsInFlight > 0) {
        break;
      }
      if (!itemIds.includes(item.id) || item.status !== "pending") {
        continue;
      }
      // A previous replacement may have removed this pick from the list;
      // snapshot loops must never restart an obsolete upload.
      if (!this.items.includes(item)) {
        continue;
      }
      const previewLease = item.previewLease;
      const file = item.file;
      if (file === null) {
        continue;
      }
      const abort = new AbortController();
      uploadsInFlight += 1;
      item.abort = abort;
      item.status = "uploading";
      item.progressPercent = 0;
      item.errorMessage = null;
      // Keep the placeholder snapshot stable until React attaches. The
      // authoritative status is published once this transfer settles.
      this.publish();
      // Do not emit progress while the upload is merely relinking its item.
      try {
        const upload = this.service.upload({
          file,
          appResourceId: anchor,
          signal: abort.signal,
          onProgress: (progress) => {
            if (item.abort !== abort || abort.signal.aborted) return;
            item.progressPercent = progress.percent;
            if (this.listeners.size > 0) this.publish();
          },
        });
        // A handler may await work before resolving or rejecting even after it has
        // abandoned an aborted request. Its result belongs to the item/lease that
        // started it, never to a later selection which may reuse the same URI.
        let value: DriveUploadImageValue;
        try {
          value = await Promise.resolve(upload);
        } catch (error) {
          // A late result of an explicitly reset/removed item must not replace
          // the current selection or mark a later retry as failed.
          if (item.abort !== abort || abort.signal.aborted || this.destroyed || !this.items.includes(item) || item.previewLease !== previewLease) {
            interrupted = true;
            return this.getValues();
          }
          throw error;
        }
        if (item.abort !== abort || abort.signal.aborted || this.destroyed || !this.items.includes(item) || item.previewLease !== previewLease) {
          interrupted = true;
          break;
        }
        item.status = "uploaded";
        item.value = value;
        item.progressPercent = null;
        item.file = null;
        item.abort = null;
        // The local pick preview is already hydrated; once the controller is
        // controlled it receives the remote Drive value. Do not stage a second
        // request (or a public share) merely to show that already-visible image.
        if (item.previewUrl !== null && value.source === "drive") {
          this.rememberPreview(value.uri, item.previewUrl, item.ownsPreviewUrl);
        }
        const resolvedPreview = value.uri ? this.resolvedPreviews.get(value.uri)?.previewUrl : null;
        if (resolvedPreview) {
          item.previewUrl ??= resolvedPreview;
        } else if (value.uri && value.source === "drive") {
          void this.resolveMissingPreviews();
        }
      } catch (error) {
        if (item.abort !== abort) continue;
        item.abort = null;
        item.progressPercent = null;
        if (this.destroyed || !this.items.includes(item) || item.previewLease !== previewLease || abort.signal.aborted) {
          continue;
        }
        item.status = "error";
        const failure = toDriveUploadImageFailure(error);
        item.errorMessage = failure.message;
        this.publish();
        this.onFailed?.({ item, error: failure });
        throw failure;
      }
      this.publish();
    }
    const values = this.getValues();
    if (!interrupted) {
      this.onUploaded?.(values);
    }
    return values;
  }

  private dropItem(
    itemId: string,
    context: { notify: boolean },
  ): void {
    const index = this.items.findIndex((item) => item.id === itemId);
    if (index < 0) {
      return;
    }
    const [item] = this.items.splice(index, 1);
    if (item !== undefined) {
      item.abort?.abort();
      this.revokePreview(item);
    }
    if (context.notify) {
      this.publish();
      this.onUploaded?.(this.getValues());
    }
  }

  private revokePreview(item: InternalItem): void {
    if (item.previewUrl !== null && item.ownsPreviewUrl) {
      this.previewUrls.revokeObjectUrl(item.previewUrl);
    }
    item.previewUrl = null;
    item.ownsPreviewUrl = false;
  }

  private rememberPreview(uri: string, previewUrl: string, ownsBlob: boolean): void {
    const previous = this.resolvedPreviews.get(uri);
    if (previous?.previewUrl === previewUrl) return;
    if (previous?.ownsObjectUrl && previous.previewUrl !== uri && !this.items.some((item) => item.previewUrl === previous.previewUrl)) {
      this.previewUrls.revokeObjectUrl(previous.previewUrl);
    }
    this.resolvedPreviews.delete(uri);
    if (this.resolvedPreviews.size >= 64) {
      const oldest = this.resolvedPreviews.entries().next();
      if (!oldest.done) {
        this.resolvedPreviews.delete(oldest.value[0]);
        if (oldest.value[1].ownsObjectUrl && !this.items.some((item) => item.previewUrl === oldest.value[1].previewUrl)) {
          this.previewUrls.revokeObjectUrl(oldest.value[1].previewUrl);
        }
      }
    }
    this.resolvedPreviews.set(uri, { previewUrl, ownsObjectUrl: ownsBlob });
  }

  private fileNameOf(value: DriveUploadImageValue): string {
    const drive = value.metadata?.drive;
    if (drive !== undefined && typeof drive.originalFileName === "string") {
      return drive.originalFileName;
    }
    return value.uri;
  }

  private transientPreviewOf(value: DriveUploadImageValue): string | null {
    if (value.source === "drive") {
      return this.resolvedPreviews.get(value.uri)?.previewUrl ?? null;
    }
    if (
      value.uri.startsWith("http://") ||
      value.uri.startsWith("https://") ||
      value.uri.startsWith("data:") ||
      value.uri.startsWith("blob:")
    ) {
      return value.uri;
    }
    return null;
  }

  private async resolveMissingPreviews(): Promise<void> {
    // A destroyed/remounted React controller must not receive preview results
    // in an older generation or overwrite a newer pick's URI.
    const generation = ++this.previewGeneration;
    const pending: Array<{ uri: string; signal: AbortSignal; generation: number }> = [];
    const candidates = new Set<string>();
    for (const item of this.items) {
      const value = item.value;
      if (item.status === "uploaded" && item.previewUrl === null && value?.source === "drive") {
        candidates.add(`drive:${value.uri}`);
      }
    }
    for (const cacheKey of candidates) {
      if (this.inflightPreviews.has(cacheKey)) continue;
      const controller = new AbortController();
      const signal = controller.signal;
      this.previewControllers.push(controller);
      this.inflightPreviews.set(cacheKey, signal);
      pending.push({ uri: cacheKey.slice('drive:'.length), signal, generation });
    }
    for (const request of pending) {
      const { uri, signal } = request;
      try {
        const previewUrl = await this.service.resolvePreview({ uri, signal });
        if (this.destroyed || request.generation !== this.previewGeneration || signal.aborted) continue;
        if (previewUrl !== null && !this.resolvedPreviews.has(uri)) {
          if (!uri.startsWith('drive://')) continue;
          // Sharing a read does not attach a blob owned by some other pick to a value.
          // A supplied value containing an HTTP URL keeps its initial value.uri (identity).
          const target = this.items.find((item) =>
            item.status === "uploaded" && item.previewUrl === null && item.value?.source === "drive" && item.value.uri === uri);
          if (target) {
            target.previewUrl = previewUrl;
            target.ownsPreviewUrl = false;
            this.rememberPreview(uri, previewUrl, false);
            this.publish();
          }
        }
      } catch {
        // A failed preview leaves the image empty/fallback; the upload stands.
      } finally {
        if (this.inflightPreviews.get(`drive:${uri}`) === signal) this.inflightPreviews.delete(`drive:${uri}`);
      }
    }
  }

  private buildSnapshot(): DriveUploadImageSnapshot {
    return {
      items: this.items.map((item) => ({ ...item })),
      values: this.items
        .filter(
          (item): item is InternalItem & { value: DriveUploadImageValue } =>
            item.status === "uploaded" && item.value !== null,
        )
        .map((item) => item.value),
      isUploading: this.items.some((item) => item.status === "uploading"),
      hasPending: this.items.some((item) => item.status === "pending"),
    };
  }

  private publish(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }
}
