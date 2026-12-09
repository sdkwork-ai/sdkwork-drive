import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, CircleAlert, ImagePlus, Loader2 } from 'lucide-react';
import {
  useDriveRuntime,
  DRIVE_PC_IMAGE_SCAN_UPLOAD_APP_RESOURCE_TYPE,
  DRIVE_PC_IMAGE_SCAN_UPLOAD_SCENE,
  DRIVE_PC_IMAGE_SCAN_UPLOAD_SOURCE,
} from 'sdkwork-drive-pc-core';
import { useTranslation } from 'sdkwork-drive-pc-commons';

/** Largest image the scan-upload channel accepts, mirroring the knowledge-base bound. */
const SCAN_UPLOAD_MAX_IMAGE_BYTES = 20 * 1024 * 1024;

type UploadPhase =
  | { kind: 'idle' }
  | { kind: 'uploading'; progress: number }
  | { kind: 'done'; fileName: string }
  | { kind: 'error'; message: string };

/**
 * Mobile scan-to-upload page.
 *
 * The desktop editor creates a temporary folder plus a short-lived writer
 * share link and renders this page's URL (with `s`, `f` and `t` query values)
 * as a QR code. Opening it on a phone signs the visitor in through the Drive
 * app's normal auth gate, then uploads the picked image into that folder with
 * the share token, so the desktop can pick the node up and retire the session.
 */
export function ScanUploadPage() {
  const runtime = useDriveRuntime();
  const { t } = useTranslation();
  const [params] = useSearchParams();
  // The share token is a capability: keep it in the URL fragment when the
  // caller configures one, so it never reaches server logs or a Referer
  // header. Query values remain supported for older QR codes.
  const fragment = useMemo(() => new URLSearchParams(
    typeof window === 'undefined' ? '' : window.location.hash.replace(/^#/, ''),
  ), []);
  const readValue = (key: string): string => (params.get(key) ?? fragment.get(key) ?? '').trim();
  const spaceId = readValue('s');
  const folderId = readValue('f');
  const token = readValue('t');
  const purpose = readValue('p') || 'cover';

  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [phase, setPhase] = useState<UploadPhase>({ kind: 'idle' });
  // The deployment publishes its real bound; the constant is only the fallback
  // used before the config arrives (or when the deployment cannot be read).
  const [maxImageBytes, setMaxImageBytes] = useState(SCAN_UPLOAD_MAX_IMAGE_BYTES);

  const invalidLink = spaceId === '' || folderId === '' || token === '';
  const title = useMemo(
    () => (purpose === 'editor-image'
      ? t('scanUpload.imageTitle', { defaultValue: '扫码上传图片' })
      : t('scanUpload.coverTitle', { defaultValue: '扫码上传封面' })),
    [purpose, t],
  );

  useEffect(() => {
    if (invalidLink) {
      return undefined;
    }
    let cancelled = false;
    void (async () => {
      try {
        const config = await runtime.sdk.app.request<{ maxImageBytes?: string }>({
          operationId: 'scanUpload.config.retrieve',
        });
        const bytes = Number(config?.maxImageBytes ?? '0');
        if (!cancelled && Number.isFinite(bytes) && bytes > 0) {
          setMaxImageBytes(bytes);
        }
      } catch {
        // The fallback bound still keeps obviously oversized files local.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [invalidLink, runtime]);

  const reset = () => {
    if (previewUrl !== null) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setPhase({ kind: 'idle' });
    if (inputRef.current !== null) {
      inputRef.current.value = '';
    }
  };

  const pick = (file: File | undefined) => {
    if (file === undefined) {
      return;
    }
    if (!file.type.startsWith('image/')) {
      setPhase({ kind: 'error', message: t('scanUpload.notImage', { defaultValue: '请选择图片文件。' }) });
      return;
    }
    if (file.size > maxImageBytes) {
      setPhase({
        kind: 'error',
        message: t('scanUpload.tooLarge', {
          defaultValue: `图片不能超过 ${Math.floor(maxImageBytes / (1024 * 1024))}MB。`,
        }),
      });
      return;
    }
    if (previewUrl !== null) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(URL.createObjectURL(file));
    setPhase({ kind: 'idle' });
  };

  const upload = async () => {
    const file = inputRef.current?.files?.[0];
    if (file === undefined) {
      return;
    }
    setPhase({ kind: 'uploading', progress: 0 });
    try {
      // Claim the writer share link before uploading: the claim grants this
      // signed-in scanner access to the session folder, so completing the
      // upload passes the node ACL even when the scanner is not the owner.
      // The owner's own claim may report "already claimed"; it is not required
      // for the upload itself, so failures are tolerated here.
      try {
        await runtime.sdk.app.request({
          operationId: 'shareLinks.claim',
          pathParams: { token },
        });
      } catch {
        // The upload's own authorization is checked by the app API below.
      }
      await runtime.sdk.app.uploader.uploadImage({
        spaceId,
        parentNodeId: folderId,
        shareToken: token,
        appResourceType: DRIVE_PC_IMAGE_SCAN_UPLOAD_APP_RESOURCE_TYPE,
        appResourceId: folderId,
        scene: DRIVE_PC_IMAGE_SCAN_UPLOAD_SCENE,
        source: DRIVE_PC_IMAGE_SCAN_UPLOAD_SOURCE,
        file,
        onProgress: (progress) => {
          const percent = progress.totalBytes > 0
            ? Math.round((progress.uploadedBytes / progress.totalBytes) * 100)
            : 0;
          setPhase({ kind: 'uploading', progress: percent });
        },
      });
      setPhase({ kind: 'done', fileName: file.name });
    } catch (error) {
      setPhase({
        kind: 'error',
        message: error instanceof Error && error.message !== ''
          ? error.message
          : t('scanUpload.failed', { defaultValue: '上传失败，请重试。' }),
      });
    }
  };

  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-[#f5f5f5] px-4 py-8 font-sans text-[#333] dark:bg-[#111] dark:text-[#eee]">
      <div className="w-full max-w-md rounded-2xl border border-[#e5e5e5] bg-white p-6 shadow-lg dark:border-[#2a2a2a] dark:bg-[#1a1a1a]">
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="mt-1 text-xs text-[#888]">
          {t('scanUpload.subtitle', { defaultValue: '选择图片后上传，电脑端会自动继续。' })}
        </p>

        {invalidLink ? (
          <div className="mt-6 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
            <CircleAlert size={18} className="mt-0.5 shrink-0" />
            <span>{t('scanUpload.invalidLink', { defaultValue: '二维码无效或已过期，请在电脑端重新发起。' })}</span>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="mt-6 flex h-56 w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-[#d4d4d4] bg-[#fafafa] transition-colors hover:border-[#3b82f6] dark:border-[#333] dark:bg-[#141414]"
            >
              {previewUrl !== null ? (
                <img src={previewUrl} alt="" className="h-full w-full object-contain" />
              ) : (
                <span className="flex flex-col items-center gap-2 text-sm text-[#888]">
                  <ImagePlus size={28} />
                  {t('scanUpload.pick', { defaultValue: '拍照或从相册选择' })}
                </span>
              )}
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(event) => pick(event.target.files?.[0])}
            />

            {phase.kind === 'uploading' ? (
              <div className="mt-4">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#eee] dark:bg-[#2a2a2a]">
                  <div className="h-full bg-[#3b82f6] transition-all" style={{ width: `${phase.progress}%` }} />
                </div>
                <p className="mt-2 flex items-center gap-2 text-xs text-[#666]">
                  <Loader2 size={13} className="animate-spin" />
                  {t('scanUpload.uploading', { defaultValue: '上传中 {{percent}}%', percent: phase.progress })}
                </p>
              </div>
            ) : null}

            {phase.kind === 'done' ? (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">
                <CheckCircle2 size={17} />
                <span>{t('scanUpload.done', { defaultValue: '上传成功，请回到电脑端继续。' })}</span>
              </div>
            ) : null}

            {phase.kind === 'error' ? (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-700">
                <CircleAlert size={17} />
                <span>{phase.message}</span>
              </div>
            ) : null}

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                disabled={phase.kind === 'uploading' || phase.kind === 'done' || previewUrl === null}
                onClick={() => void upload()}
                className="flex-1 rounded-xl bg-[#3b82f6] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#2563eb] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {t('scanUpload.confirm', { defaultValue: '上传' })}
              </button>
              <button
                type="button"
                onClick={reset}
                disabled={phase.kind === 'uploading'}
                className="rounded-xl border border-[#e5e5e5] px-4 py-3 text-sm text-[#555] dark:border-[#333] dark:text-[#bbb] disabled:opacity-40"
              >
                {t('scanUpload.reset', { defaultValue: '重选' })}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
