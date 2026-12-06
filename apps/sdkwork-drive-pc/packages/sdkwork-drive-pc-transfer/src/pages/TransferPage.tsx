import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Ban,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  FileText,
  Folder,
  Inbox,
  Pause,
  Play,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  confirmDriveSensitiveAction,
  formatDriveBytes,
  formatTransferInterruptionMessage,
  formatTransferJobProgressDetail,
  useTranslation,
} from 'sdkwork-drive-pc-commons';
import {
  canCancelTransferJob,
  canPauseTransferJob,
  canResumeTransferJob,
  isActiveTransferStatus,
  resolveTransferOpenUrl,
  type DownloadJob,
} from 'sdkwork-drive-pc-types';

interface TransferPageProps {
  downloadJobs: DownloadJob[];
  setDownloadJobs: React.Dispatch<React.SetStateAction<DownloadJob[]>>;
  onOpenDownload?: (url: string) => Promise<void> | void;
  onRetryJob: (job: DownloadJob) => void;
  onCancelJob: (id: string) => void;
  onPauseJob?: (id: string) => void;
  onResumeJob?: (id: string) => void;
}

type FilterStatus = 'all' | 'active' | 'completed' | 'paused' | 'cancelled-failed';

const LIST_GRID_CLASS =
  'grid grid-cols-[minmax(0,1fr)_104px_minmax(0,1.25fr)_128px_92px] items-center gap-3';

const FILE_ICON_TONES = {
  blue: 'border-blue-200/50 bg-blue-50 text-blue-500 dark:border-blue-900/40 dark:bg-blue-950/20',
  rose: 'border-rose-200/50 bg-rose-50 text-rose-500 dark:border-rose-900/40 dark:bg-rose-950/20',
  violet: 'border-violet-200/50 bg-violet-50 text-violet-500 dark:border-violet-900/40 dark:bg-violet-950/20',
  amber: 'border-amber-200/50 bg-amber-50 text-amber-500 dark:border-amber-900/40 dark:bg-amber-950/20',
  emerald: 'border-emerald-200/50 bg-emerald-50 text-emerald-500 dark:border-emerald-900/40 dark:bg-emerald-950/20',
  slate: 'border-slate-200/60 bg-slate-50 text-slate-500 dark:border-neutral-700/50 dark:bg-neutral-800/50 dark:text-neutral-300',
} as const;

type FileIconTone = keyof typeof FILE_ICON_TONES;

function resolveFileIconTone(job: DownloadJob): FileIconTone {
  if (job.fileType === 'folder') {
    return 'amber';
  }
  const mime = (job.mimeType ?? '').toLowerCase();
  const name = job.fileName.toLowerCase();
  if (mime.includes('pdf') || name.endsWith('.pdf')) {
    return 'rose';
  }
  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|avif)$/.test(name)) {
    return 'rose';
  }
  if (mime.startsWith('video/') || /\.(mp4|mov|webm|mkv)$/.test(name)) {
    return 'violet';
  }
  if (mime.startsWith('audio/') || /\.(mp3|wav|flac|aac|m4a)$/.test(name)) {
    return 'amber';
  }
  if (mime.includes('zip') || /\.(zip|rar|7z|tar|gz)$/.test(name)) {
    return 'slate';
  }
  if (mime.includes('spreadsheet') || /\.(xlsx?|csv)$/.test(name)) {
    return 'emerald';
  }
  if (mime.includes('presentation') || /\.(pptx?)$/.test(name)) {
    return 'amber';
  }
  return 'blue';
}

export function TransferPage({
  downloadJobs,
  setDownloadJobs,
  onOpenDownload,
  onRetryJob,
  onCancelJob,
  onPauseJob,
  onResumeJob,
}: TransferPageProps) {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');

  const formatSize = formatDriveBytes;

  const metrics = useMemo(() => {
    return {
      total: downloadJobs.length,
      active: downloadJobs.filter((job) => isActiveTransferStatus(job.status)).length,
      completed: downloadJobs.filter(
        (job) => job.status === 'completed' || job.status === 'ready',
      ).length,
      paused: downloadJobs.filter((job) => job.status === 'paused').length,
      failed: downloadJobs.filter(
        (job) => job.status === 'cancelled' || job.status === 'failed',
      ).length,
    };
  }, [downloadJobs]);

  const filteredJobs = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return downloadJobs.filter((job) => {
      if (needle && !job.fileName.toLowerCase().includes(needle)) {
        return false;
      }
      if (statusFilter === 'active') {
        return isActiveTransferStatus(job.status);
      }
      if (statusFilter === 'completed') {
        return job.status === 'completed' || job.status === 'ready';
      }
      if (statusFilter === 'paused') {
        return job.status === 'paused';
      }
      if (statusFilter === 'cancelled-failed') {
        return job.status === 'cancelled' || job.status === 'failed';
      }
      return true;
    });
  }, [downloadJobs, searchQuery, statusFilter]);

  const tabs: ReadonlyArray<{ id: FilterStatus; label: string; count: number }> = [
    { id: 'all', label: t('transfer.allTransfers'), count: metrics.total },
    { id: 'active', label: t('transfer.activeTransfers'), count: metrics.active },
    { id: 'completed', label: t('transfer.completed'), count: metrics.completed },
    { id: 'paused', label: t('transfer.paused'), count: metrics.paused },
    { id: 'cancelled-failed', label: t('transfer.wipedCanceled'), count: metrics.failed },
  ];

  const handleRetry = (job: DownloadJob) => {
    onRetryJob(job);
  };

  const handleRemove = (id: string) => {
    setDownloadJobs((prev) => prev.filter((job) => job.id !== id));
  };

  const handleOpenDownload = (job: DownloadJob) => {
    if (!onOpenDownload) {
      return;
    }
    const openUrl = resolveTransferOpenUrl(job);
    if (!openUrl) {
      return;
    }
    void onOpenDownload(openUrl);
  };

  const handleClearFinished = () => {
    setDownloadJobs((prev) =>
      prev.filter((job) => job.status !== 'completed' && job.status !== 'ready'),
    );
  };

  const handleCancelAllActive = () => {
    downloadJobs
      .filter((job) => isActiveTransferStatus(job.status))
      .forEach((job) => onCancelJob(job.id));
  };

  const handleClearAll = () => {
    if (!confirmDriveSensitiveAction(t('transfer.clearLogsConfirm'), true)) {
      return;
    }
    downloadJobs
      .filter((job) => isActiveTransferStatus(job.status))
      .forEach((job) => onCancelJob(job.id));
    setDownloadJobs([]);
  };

  const getStatusStyle = (status: DownloadJob['status']) => {
    switch (status) {
      case 'connecting':
        return { text: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/25', border: 'border-blue-100 dark:border-blue-950/40' };
      case 'compressing':
        return { text: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-950/25', border: 'border-amber-100 dark:border-amber-950/40' };
      case 'downloading':
        return { text: 'text-sky-600 dark:text-sky-400', bg: 'bg-sky-50 dark:bg-sky-950/25', border: 'border-sky-100 dark:border-sky-950/40' };
      case 'uploading':
        return { text: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-950/25', border: 'border-indigo-100 dark:border-indigo-950/40' };
      case 'checking':
        return { text: 'text-teal-600 dark:text-teal-400', bg: 'bg-teal-50 dark:bg-teal-950/25', border: 'border-teal-100 dark:border-teal-950/40' };
      case 'ready':
      case 'completed':
        return { text: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/20', border: 'border-emerald-100 dark:border-emerald-950/35' };
      case 'paused':
        return { text: 'text-slate-600 dark:text-neutral-300', bg: 'bg-slate-100 dark:bg-neutral-800/60', border: 'border-slate-200 dark:border-neutral-700/60' };
      case 'cancelled':
      case 'failed':
        return { text: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-950/25', border: 'border-rose-100 dark:border-rose-950/40' };
      default:
        return { text: 'text-gray-500 dark:text-zinc-400', bg: 'bg-gray-50 dark:bg-zinc-800', border: 'border-gray-100 dark:border-zinc-700' };
    }
  };

  const getStatusLabel = (status: DownloadJob['status']) => {
    switch (status) {
      case 'connecting':
        return t('downloadManager.connecting');
      case 'compressing':
        return t('downloadManager.compressing');
      case 'downloading':
        return t('downloadManager.downloading');
      case 'uploading':
        return t('downloadManager.uploading');
      case 'checking':
        return t('downloadManager.scanningVirus');
      case 'ready':
        return t('downloadManager.ready');
      case 'completed':
        return t('downloadManager.completed');
      case 'paused':
        return t('downloadManager.paused');
      case 'cancelled':
        return t('downloadManager.cancelled');
      case 'failed':
        return t('downloadManager.failed');
      default:
        return status;
    }
  };

  const renderFileTypeLabel = (job: DownloadJob) => {
    if (job.fileType === 'folder') {
      return t('transfer.folderArchive');
    }
    const extensionMatch = /\.([A-Za-z0-9]{1,6})$/.exec(job.fileName.trim());
    if (extensionMatch) {
      return extensionMatch[1].toUpperCase();
    }
    const subtype = job.mimeType?.split('/')[1]?.split('.').pop();
    return subtype ? subtype.toUpperCase() : t('transfer.document');
  };

  return (
    <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white transition-colors dark:bg-[#151515]">
      {/* The sidebar already names the section visually; keep the heading for AT. */}
      <h1 className="sr-only">{t('sidebar.transferCenter')}</h1>
      {/* Toolbar: tabs on the left, search and bulk actions on the right. */}
      <header className="shrink-0 border-b border-[#ececec] bg-white select-none dark:border-[#242424] dark:bg-[#151515]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-8">
          <nav
            className="flex max-w-full shrink-0 flex-nowrap items-center gap-1 overflow-x-auto"
            role="tablist"
            aria-label={t('sidebar.transferCenter')}
          >
            {tabs.map((tab) => {
              const isActive = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`transfer-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls="transfer-job-list"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/35 dark:text-blue-300'
                      : 'text-gray-500 hover:bg-gray-50 hover:text-gray-800 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-neutral-200'
                  }`}
                >
                  {tab.label}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      isActive
                        ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-200'
                        : 'bg-gray-100 text-gray-500 dark:bg-neutral-800 dark:text-neutral-400'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <div className="relative w-[210px] max-w-[46vw] lg:w-[250px]">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-neutral-500"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={t('transfer.searchTransfers')}
                aria-label={t('transfer.searchTransfers')}
                className="h-9 w-full rounded-lg border border-transparent bg-[#f5f5f5] pl-9 pr-8 text-[12.5px] text-gray-800 outline-none transition-all placeholder:text-gray-400 focus:border-blue-500 focus:bg-white focus:shadow-[0_0_0_3px_rgba(59,130,246,0.12)] dark:bg-[#222] dark:text-gray-200 dark:placeholder:text-neutral-600 dark:focus:bg-[#1c1c1c]"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-gray-400 transition-colors hover:text-gray-700 dark:hover:text-gray-200"
                  aria-label={t('transfer.clearSearch')}
                  title={t('transfer.clearSearch')}
                >
                  <X size={14} />
                </button>
              ) : null}
            </div>

            {metrics.active > 0 ? (
              <button
                type="button"
                onClick={handleCancelAllActive}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-neutral-500 dark:hover:bg-rose-950/25 dark:hover:text-rose-400"
                aria-label={t('transfer.cancelAllActive')}
                title={t('transfer.cancelAllActive')}
              >
                <Ban size={16} />
              </button>
            ) : null}
            {metrics.completed > 0 ? (
              <button
                type="button"
                onClick={handleClearFinished}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                aria-label={t('transfer.clearFinished')}
                title={t('transfer.clearFinished')}
              >
                <CheckCheck size={16} />
              </button>
            ) : null}
            {metrics.total > 0 ? (
              <button
                type="button"
                onClick={handleClearAll}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-rose-600 dark:hover:bg-neutral-800 dark:hover:text-rose-400"
                aria-label={t('transfer.clearLogs')}
                title={t('transfer.clearLogs')}
              >
                <Trash2 size={16} />
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-8">
        <div className="overflow-hidden rounded-xl border border-[#ececec] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:border-neutral-800/70 dark:bg-[#1a1a1a]/25">
          <div
            className={`${LIST_GRID_CLASS} border-b border-[#ececec] bg-[#fafafa] px-4 py-2.5 text-[10.5px] font-bold uppercase tracking-wider text-gray-400 select-none dark:border-neutral-800/70 dark:bg-[#121212] dark:text-neutral-500`}
          >
            <div>{t('transfer.resourceInfo')}</div>
            <div>{t('transfer.status')}</div>
            <div>{t('transfer.transferState')}</div>
            <div className="text-right">{t('transfer.transferredSize')}</div>
            <div />
          </div>

          <div
            id="transfer-job-list"
            role="tabpanel"
            aria-labelledby={`transfer-tab-${statusFilter}`}
          >
            {filteredJobs.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-20 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-gray-100 bg-gray-50 text-gray-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-500">
                  <Inbox size={22} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-gray-800 dark:text-gray-200">
                    {downloadJobs.length === 0
                      ? t('transfer.noTransfers')
                      : t('transfer.noMatchingTransfers')}
                  </h4>
                  <p className="mx-auto mt-1 max-w-[320px] text-xs leading-relaxed text-gray-400 dark:text-neutral-500">
                    {downloadJobs.length === 0
                      ? t('transfer.noTransfersDesc')
                      : t('transfer.noLogText')}
                  </p>
                </div>
                {downloadJobs.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (searchQuery) {
                        setSearchQuery('');
                        return;
                      }
                      setStatusFilter('all');
                    }}
                    className="rounded-lg bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-600 transition-colors hover:bg-blue-100 dark:bg-blue-900/15 dark:text-blue-300 dark:hover:bg-blue-900/30"
                  >
                    {searchQuery ? t('transfer.clearSearch') : t('transfer.viewAllTransfers')}
                  </button>
                ) : null}
              </div>
            ) : (
              filteredJobs.map((job) => {
                const styles = getStatusStyle(job.status);
                const isWorking = isActiveTransferStatus(job.status);
                const canCancel = canCancelTransferJob(job);
                const canPause = canPauseTransferJob(job);
                const canResume = canResumeTransferJob(job);
                const canOpen = Boolean(resolveTransferOpenUrl(job));
                const isFailed = job.status === 'cancelled' || job.status === 'failed';
                const direction = job.type === 'upload' ? 'upload' : job.type === 'download' ? 'download' : undefined;
                const showProgressDetail =
                  job.status === 'downloading' || job.status === 'uploading';

                return (
                  <div
                    key={job.id}
                    className={`${LIST_GRID_CLASS} border-b border-[#f3f3f3] px-4 py-3 transition-colors last:border-b-0 hover:bg-[#f8fafc] dark:border-neutral-800/50 dark:hover:bg-[#202020]/40`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${FILE_ICON_TONES[resolveFileIconTone(job)]}`}
                      >
                        {job.fileType === 'folder' ? (
                          <Folder size={18} className="fill-current" />
                        ) : (
                          <FileText size={18} />
                        )}
                      </span>
                      <div className="min-w-0">
                        <span
                          className="block truncate text-[13px] font-semibold text-gray-800 dark:text-gray-100"
                          title={job.fileName}
                        >
                          {job.fileName}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-gray-400 dark:text-neutral-500">
                          {direction ? (
                            <>
                              <span
                                className={
                                  direction === 'upload'
                                    ? 'flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400'
                                    : 'flex items-center gap-0.5 text-sky-600 dark:text-sky-400'
                                }
                              >
                                {direction === 'upload' ? (
                                  <ArrowUp size={10} strokeWidth={2.6} />
                                ) : (
                                  <ArrowDown size={10} strokeWidth={2.6} />
                                )}
                                {direction === 'upload'
                                  ? t('transfer.uploadDirection')
                                  : t('transfer.downloadDirection')}
                              </span>
                              <span className="text-gray-300 dark:text-neutral-700">·</span>
                            </>
                          ) : null}
                          <span className="truncate">{renderFileTypeLabel(job)}</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold ${styles.border} ${styles.bg} ${styles.text}`}
                      >
                        {isWorking ? (
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current opacity-80" />
                        ) : null}
                        {job.status === 'ready' || job.status === 'completed' ? (
                          <CheckCircle2 size={11} />
                        ) : null}
                        {job.status === 'failed' ? <AlertCircle size={11} /> : null}
                        {job.status === 'cancelled' ? <Ban size={11} /> : null}
                        {getStatusLabel(job.status)}
                      </span>
                    </div>

                    <div className="space-y-1.5 pr-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono font-bold text-gray-700 dark:text-gray-200">
                          {job.progress}%
                        </span>
                        {showProgressDetail ? (
                          <span className="truncate font-mono text-[10px] text-gray-400 dark:text-neutral-500">
                            {formatTransferJobProgressDetail(job, t)}
                          </span>
                        ) : null}
                      </div>
                      <div
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={job.progress}
                        aria-label={`${job.fileName} ${job.progress}%`}
                        className={`relative h-1.5 w-full overflow-hidden rounded-full ${
                          isFailed
                            ? 'bg-rose-100 dark:bg-rose-950/30'
                            : 'bg-[#ededed] dark:bg-neutral-800'
                        }`}
                      >
                        <div
                          className={`absolute left-0 top-0 h-full rounded-full transition-all duration-300 ${
                            job.status === 'completed'
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                              : job.status === 'ready'
                                ? 'bg-emerald-500'
                                : job.status === 'paused'
                                  ? 'bg-slate-400'
                                  : job.status === 'cancelled' || job.status === 'failed'
                                    ? 'bg-rose-500'
                                    : 'bg-blue-600'
                          }`}
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>
                      {isFailed && job.errorMessage ? (
                        <p
                          className="line-clamp-2 text-[10px] font-medium leading-snug text-rose-600 dark:text-rose-400"
                          role="alert"
                        >
                          {formatTransferInterruptionMessage(job.errorMessage, t)}
                        </p>
                      ) : null}
                    </div>

                    <div className="select-none pr-2 text-right font-mono text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                      {formatSize(job.downloadedSize)} / {formatSize(job.totalSize)}
                    </div>

                    <div className="flex items-center justify-end gap-0.5">
                      {canResume && onResumeJob ? (
                        <button
                          type="button"
                          onClick={() => onResumeJob(job.id)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-blue-600 transition-colors hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/25"
                          aria-label={t('transfer.resumeTransfer')}
                          title={t('transfer.resumeTransfer')}
                        >
                          <Play size={14} className="fill-current" />
                        </button>
                      ) : null}
                      {canPause && onPauseJob ? (
                        <button
                          type="button"
                          onClick={() => onPauseJob(job.id)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-amber-600 transition-colors hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/25"
                          aria-label={t('transfer.pauseTransfer')}
                          title={t('transfer.pauseTransfer')}
                        >
                          <Pause size={14} className="fill-current" />
                        </button>
                      ) : null}
                      {canCancel ? (
                        <button
                          type="button"
                          onClick={() => onCancelJob(job.id)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/25"
                          aria-label={t('transfer.cancelTransfer')}
                          title={t('transfer.cancelTransfer')}
                        >
                          <X size={14} />
                        </button>
                      ) : null}
                      {canOpen ? (
                        <button
                          type="button"
                          onClick={() => handleOpenDownload(job)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-emerald-600 transition-colors hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/25"
                          aria-label={t('transfer.openDownload')}
                          title={t('transfer.openDownload')}
                        >
                          <ExternalLink size={14} />
                        </button>
                      ) : null}
                      {isFailed ? (
                        <button
                          type="button"
                          onClick={() => handleRetry(job)}
                          className="flex h-7 items-center gap-1 rounded-md border border-blue-100 px-2 text-[11px] font-semibold text-blue-600 transition-colors hover:bg-blue-50 dark:border-blue-950/50 dark:text-blue-400 dark:hover:bg-blue-950/25"
                          aria-label={t('transfer.retryTransfer')}
                          title={t('transfer.retryTransfer')}
                        >
                          <RotateCcw size={12} />
                          {t('downloadManager.retry')}
                        </button>
                      ) : null}
                      {!isWorking ? (
                        <button
                          type="button"
                          onClick={() => handleRemove(job.id)}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-gray-400 opacity-70 transition-all hover:bg-gray-100 hover:text-gray-700 hover:opacity-100 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                          aria-label={t('transfer.removeLog')}
                          title={t('transfer.removeLog')}
                        >
                          <Trash2 size={13} />
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
