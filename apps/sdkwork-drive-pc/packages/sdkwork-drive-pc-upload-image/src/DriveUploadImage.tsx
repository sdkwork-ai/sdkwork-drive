import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ForwardedRef,
  type ReactNode,
} from "react";
import { ImagePlus, RefreshCw, X } from "lucide-react";
import {
  describeDriveUploadImageRejection,
  mergeDriveUploadImageCopy,
  DriveUploadImageController,
  type DriveUploadImageCopy,
  type DriveUploadImageError,
  type DriveUploadImageRejectionCode,
  type DriveUploadImageService,
  type DriveUploadImageValue,
} from "@sdkwork/drive-upload-image-core";
import {
  useDriveUploadImageControlledValue,
  useDriveUploadImageController,
  useDriveUploadImageSnapshot,
} from "./useDriveUploadImageController";

/**
 * PC shell of the reusable Drive image-upload field: a single configurable
 * image slot (avatar circle by default) backed by the injected
 * `DriveUploadImageService`. The component never composes upload intent
 * (`DRIVE_SPEC.md` §18.3) and renders only transient previews.
 *
 * Persist-first hosts render this same placeholder in create dialogs: pass
 * `appResourceId` as a function returning `null` so a picked file parks in the
 * field's own controller, then flush it through the ref handle —
 * `ref.uploadPending({ appResourceId })` after the entity exists. This is the
 * same first-class flow the mini-program shell exposes as
 * `chooseAndUpload`/`uploadPending`; `onPendingChange` reports the parked
 * state so hosts can gate their submit buttons on it.
 */

export type DriveUploadImageShape = "circle" | "rounded" | "square";

/** Imperative surface for hosts driving the persist-first flow. */
export interface DriveUploadImageHandle {
  /**
   * Uploads parked pending files against the given entity anchor and resolves
   * with the full uploaded value set. Resolves with the current values when
   * nothing is parked.
   */
  uploadPending(
    options?: { appResourceId?: string | null },
  ): Promise<readonly DriveUploadImageValue[]>;
  /** `true` while a picked file waits for its entity anchor. */
  hasPending(): boolean;
  /** Uploaded values currently held by the field. */
  getValues(): readonly DriveUploadImageValue[];
  /** Drops every value, including a parked pending pick. */
  clear(): void;
}

export interface DriveUploadImageProps {
  /** Injected by the host service layer (`createDriveUploadImageService`). */
  service: DriveUploadImageService;
  /** Inject a pre-built controller (tests, shared state); optional. */
  controller?: DriveUploadImageController;
  /** Controlled uploaded value; omit for uncontrolled usage. */
  value?: DriveUploadImageValue | null;
  onChange?: (value: DriveUploadImageValue | null) => void;
  /** Entity anchor at upload time; a function supports persist-first flows. */
  appResourceId?: string | (() => string | null | undefined);
  accept?: readonly string[];
  maxSizeBytes?: number;
  shape?: DriveUploadImageShape;
  sizePx?: number;
  disabled?: boolean;
  /** Renders the image without pick/remove affordances. */
  readOnly?: boolean;
  label?: string;
  description?: string;
  alt?: string;
  showProgress?: boolean;
  copy?: Partial<DriveUploadImageCopy>;
  className?: string;
  /**
   * Fires whenever the field starts or stops holding a parked pending pick;
   * persist-first hosts wire it to their submit-button state.
   */
  onPendingChange?: (hasPending: boolean) => void;
  /**
   * Fires whenever an upload starts or settles. Hosts that persist the value
   * on submit use it to keep the submit action disabled until the fresh value
   * exists, so a save cannot race the upload.
   */
  onUploadingChange?: (uploading: boolean) => void;
  onFileRejected?: (rejection: { code: DriveUploadImageRejectionCode }) => void;
  onUploadError?: (error: DriveUploadImageError) => void;
}

function cx(...names: Array<string | false | null | undefined>): string {
  return names.filter((name) => typeof name === "string" && name !== "").join(" ");
}

const SHAPE_RADIUS: Record<DriveUploadImageShape, string> = {
  circle: "rounded-full",
  rounded: "rounded-xl",
  square: "rounded-none",
};

export const DriveUploadImage = forwardRef<DriveUploadImageHandle, DriveUploadImageProps>(
  function DriveUploadImage(
    props: DriveUploadImageProps,
    ref: ForwardedRef<DriveUploadImageHandle>,
  ): ReactNode {
    const {
      service,
      controller: externalController,
      value,
      onChange,
      appResourceId,
      accept,
      maxSizeBytes,
      shape = "circle",
      sizePx = 96,
      disabled = false,
      readOnly = false,
      label,
      description,
      alt,
      showProgress = true,
      copy: copyOverride,
      className,
      onPendingChange,
      onUploadingChange,
      onFileRejected,
      onUploadError,
    } = props;

    const copy = useMemo(() => mergeDriveUploadImageCopy(copyOverride), [copyOverride]);
    const inputRef = useRef<HTMLInputElement>(null);
    const [dragOver, setDragOver] = useState(false);
    const onPendingChangeRef = useRef(onPendingChange);
    onPendingChangeRef.current = onPendingChange;
    const onUploadingChangeRef = useRef(onUploadingChange);
    onUploadingChangeRef.current = onUploadingChange;

    const resolveAppResourceId = useMemo(() => {
      if (typeof appResourceId === "function") {
        return appResourceId;
      }
      return () => appResourceId ?? null;
    }, [appResourceId]);

    const controller = useDriveUploadImageController(
      {
        service,
        accept,
        maxSizeBytes,
        resolveAppResourceId,
        onRejected: (rejection) => onFileRejected?.({ code: rejection.code }),
        onFailed: (failure) => onUploadError?.(failure.error),
        onUploaded: (values) => onChange?.(values[values.length - 1] ?? null),
      },
      externalController,
    );
    const snapshot = useDriveUploadImageSnapshot(controller);
    useDriveUploadImageControlledValue(
      controller,
      value === undefined ? undefined : value === null ? [] : [value],
    );

    useImperativeHandle(
      ref,
      (): DriveUploadImageHandle => ({
        uploadPending: (options) => controller.uploadPending(options),
        hasPending: () => controller.getSnapshot().hasPending,
        getValues: () => controller.getValues(),
        clear: () => controller.clear(),
      }),
      [controller],
    );

    const hasPending = snapshot.hasPending;
    useEffect(() => {
      onPendingChangeRef.current?.(hasPending);
    }, [hasPending]);

    const uploadingAny = snapshot.isUploading;
    useEffect(() => {
      onUploadingChangeRef.current?.(uploadingAny);
    }, [uploadingAny]);

    const displayed = snapshot.items[snapshot.items.length - 1] ?? null;
    const previewSrc = displayed?.previewUrl ?? null;
    const isUploading = displayed?.status === "uploading";
    const isUploaded = displayed?.status === "uploaded" && previewSrc !== null;
    const interactive = !disabled && !readOnly && !isUploading;

    const openPicker = (): void => {
      if (interactive) {
        inputRef.current?.click();
      }
    };

    const handleInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
      const files = Array.from(event.target.files ?? []);
      event.target.value = "";
      if (files.length > 0) {
        void controller.addFiles(files);
      }
    };

    const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
      event.preventDefault();
      setDragOver(false);
      if (interactive) {
        const files = Array.from(event.dataTransfer.files);
        if (files.length > 0) {
          void controller.addFiles(files);
        }
      }
    };

    const removeImage = (): void => {
      if (disabled || isUploading || displayed === null) {
        return;
      }
      controller.removeItem(displayed.id);
    };

    const sizeStyle = { width: `${sizePx}px`, height: `${sizePx}px` };
    /*
     * Interior scale of the empty slot.
     *
     * The slot is a fixed square and clips its content, so every inner element
     * has to be derived from that square rather than from a constant: at the
     * 56–80px sizes the admin drawers actually use, a fixed 40px badge plus a
     * two-line label overflowed the box and the label was cut off mid-word.
     *
     * Layout is chosen off the square's height:
     * - `sizePx >= 88` keeps the badge above the label (the large cover slot);
     * - smaller slots stack nothing: a centred badge with its own tooltip, and
     *   the label moves below the square where there is room for it. Showing an
     *   icon-plus-text stack in a 56px box can only clip.
     */
    const showLabelInside = sizePx >= 88;
    const iconSize = Math.min(
      Math.round(sizePx * 0.34),
      Math.round(sizePx * 0.5 - 8),
    );
    const badgeSize = Math.max(18, Math.round(sizePx * (showLabelInside ? 0.42 : 0.5)));
    const rejectionText =
      displayed?.status === "rejected" && displayed.rejectionCode !== null
        ? describeDriveUploadImageRejection(displayed.rejectionCode, copy, { maxSizeBytes })
        : null;
    const errorText = displayed?.status === "error" ? (displayed.errorMessage ?? copy.uploadFailed) : null;

    return (
      <div className={cx("inline-flex flex-col items-center gap-1.5", className)}>
        {/* Centre the square with the label and hint lines under it: a stretched
            flex item left-aligns the square while the label centres, so the pair
            looked off by half a label width at every slot size. */}
        {label !== undefined && label !== "" ? (
          <span className="text-sm font-medium text-neutral-700 dark:text-neutral-300">{label}</span>
        ) : null}
        <div
          className={cx(
            "group relative flex items-center justify-center overflow-hidden border-2 border-dashed transition-colors duration-150",
            SHAPE_RADIUS[shape],
            interactive ? "cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500" : "cursor-default",
            dragOver && interactive
              ? "border-blue-500 bg-blue-50 ring-4 ring-blue-500/10 dark:bg-blue-950/40"
              : isUploaded
                ? "border-transparent"
                : cx(
                    "border-neutral-300 bg-neutral-50 dark:border-neutral-600 dark:bg-neutral-800",
                    interactive && "hover:border-blue-400 hover:bg-blue-50/60 dark:hover:border-blue-500 dark:hover:bg-blue-950/30",
                  ),
            disabled || readOnly ? "opacity-60" : "",
          )}
          style={sizeStyle}
          role="button"
          tabIndex={interactive ? 0 : -1}
          aria-label={
            displayed?.status === "uploaded" ? copy.replaceImage : copy.pickImage
          }
          aria-busy={isUploading}
          aria-disabled={!interactive}
          onClick={openPicker}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openPicker();
            }
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          {previewSrc !== null ? (
            <img
              src={previewSrc}
              alt={alt ?? displayed?.fileName ?? copy.pickImage}
              className="h-full w-full object-cover"
              draggable={false}
            />
          ) : (
            <span
              className={cx(
                "flex min-w-0 max-w-full flex-col items-center justify-center text-neutral-400 dark:text-neutral-500",
                showLabelInside ? "gap-1 p-1" : "p-0",
              )}
            >
              <span
                className="flex shrink-0 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-neutral-200 dark:bg-neutral-700 dark:ring-neutral-600"
                style={{ width: badgeSize, height: badgeSize }}
              >
                <ImagePlus aria-hidden="true" size={iconSize} />
              </span>
              {showLabelInside ? (
                <span
                  className="block w-full truncate px-0.5 text-center font-medium leading-tight"
                  style={{ fontSize: Math.max(9, Math.round(sizePx * 0.105)) }}
                >
                  {copy.pickImage}
                </span>
              ) : null}
            </span>
          )}

          {isUploaded && interactive ? (
            <span className="absolute inset-0 hidden flex-col items-center justify-center gap-1 bg-black/45 text-white group-hover:flex">
              <RefreshCw aria-hidden="true" size={Math.max(12, Math.round(sizePx * 0.22))} />
              {showLabelInside ? (
                <span className="block w-full truncate px-0.5 text-center font-medium leading-tight" style={{ fontSize: Math.max(9, Math.round(sizePx * 0.105)) }}>
                  {copy.replaceImage}
                </span>
              ) : null}
            </span>
          ) : null}

          {isUploading && showProgress ? (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-black/40 text-white">
              {showLabelInside ? (
                <span
                  className="block max-w-full truncate px-0.5 text-center font-medium"
                  style={{ fontSize: Math.max(9, Math.round(sizePx * 0.105)) }}
                >
                  {copy.uploading}
                </span>
              ) : null}
              <span
                className="tabular-nums font-semibold"
                style={{ fontSize: Math.max(9, Math.round(sizePx * 0.13)) }}
              >
                {displayed?.progressPercent ?? 0}%
              </span>
              <span className="absolute bottom-0 left-0 h-1 bg-blue-400 transition-all" style={{ width: `${displayed?.progressPercent ?? 0}%` }} />
            </span>
          ) : null}
        </div>

        {/* Small slots carry the action label under the square instead of inside
            it, so the affordance still reads without clipping the box. */}
        {!showLabelInside && !readOnly ? (
          <span className="max-w-full truncate text-center text-[11px] font-medium leading-tight text-neutral-500 dark:text-neutral-400">
            {displayed?.status === "uploaded" ? copy.replaceImage : copy.pickImage}
          </span>
        ) : null}

        <span className="flex items-center gap-2">
          {displayed !== null && !readOnly ? (
            <button
              type="button"
              className={cx(
                "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs",
                disabled || isUploading
                  ? "cursor-not-allowed text-neutral-400 dark:text-neutral-600"
                  : "text-neutral-500 hover:bg-red-50 hover:text-red-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-neutral-400 dark:hover:bg-red-950/40",
              )}
              aria-label={copy.removeImage}
              disabled={disabled || isUploading}
              onClick={removeImage}
            >
              <X aria-hidden="true" size={12} />
              {copy.removeImage}
            </button>
          ) : null}
          {displayed?.status === "error" ? (
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-blue-600 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-blue-400 dark:hover:bg-blue-950/40"
              aria-label={copy.retryUpload}
              disabled={disabled}
              onClick={() => void controller.retryItem(displayed.id)}
            >
              <RefreshCw aria-hidden="true" size={12} />
              {copy.retryUpload}
            </button>
          ) : null}
        </span>

        {rejectionText !== null || errorText !== null ? (
          <span role="alert" className="text-xs text-red-600 dark:text-red-400">
            {rejectionText ?? errorText}
          </span>
        ) : null}
        {description !== undefined && description !== "" ? (
          <span className="text-xs text-neutral-500 dark:text-neutral-400">{description}</span>
        ) : null}

        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept={(accept ?? ["image/*"]).join(",")}
          multiple={false}
          disabled={!interactive}
          aria-hidden="true"
          tabIndex={-1}
          onChange={handleInputChange}
        />
      </div>
    );
  },
);
