import type { FilePreviewLabels } from 'sdkwork-drive-pc-file-preview';

/** drive 字典的取值函数签名（`useTranslation().t` 的结构子集）。 */
export type DriveDictionaryTranslate = (
  key: string,
  params?: Record<string, string | number>,
) => string;

/**
 * 把 drive 字典折成文件预览组件的 labels。
 *
 * 预览包有意不认识宿主的字典：本地化发生在这一层。字典里翻过的字段用译文，没翻的
 * 字段直接不传，由预览包用英文兜底——漏翻只影响一个词条，不会让整个预览露出
 * `filePreview.save` 这样的 key。
 *
 * 放在 commons 而不是某个功能包里，是因为 bucket 管理端与 drive 控制台挂的是同一批
 * 预览组件、读的也是同一份 `drive/commons` 字典；两处各写一份映射迟早会漂移。
 */
export function buildFilePreviewLabels(
  t: DriveDictionaryTranslate,
): Partial<FilePreviewLabels> {
  return {
    preview: t('filePreviewPreview'),
    edit: t('filePreviewEdit'),
    editHint: t('filePreviewEditHint'),
    previousFile: t('filePreviewPreviousFile'),
    nextFile: t('filePreviewNextFile'),
    position: t('filePreviewPosition'),
    save: t('filePreviewSave'),
    saving: t('filePreviewSaving'),
    saved: t('filePreviewSaved'),
    saveFailed: t('filePreviewSaveFailed'),
    discardChanges: t('filePreviewDiscardChanges'),
    unsavedChanges: t('filePreviewUnsavedChanges'),
    unsavedCloseConfirm: t('filePreviewUnsavedCloseConfirm'),
    cancel: t('cancel'),
    download: t('download'),
    downloadFailed: t('downloadError'),
    openInNewTab: t('filePreviewOpenInNewTab'),
    close: t('bucketsBrowseClose'),
    loading: t('filePreviewLoading'),
    loadFailed: t('filePreviewLoadFailed'),
    retry: t('overviewRetry'),
    tooLargeTitle: t('filePreviewTooLargeTitle'),
    tooLargeHint: t('filePreviewTooLargeHint'),
    unavailableTitle: t('filePreviewUnavailableTitle'),
    unavailableHint: t('filePreviewUnavailableHint'),
    emptyFile: t('filePreviewEmptyFile'),
    zoomIn: t('filePreviewZoomIn'),
    zoomOut: t('filePreviewZoomOut'),
    rotate: t('filePreviewRotate'),
    fitToScreen: t('filePreviewFitToScreen'),
    actualSize: t('filePreviewActualSize'),
    wrapLines: t('filePreviewWrapLines'),
    unwrapLines: t('filePreviewUnwrapLines'),
    rendered: t('filePreviewRendered'),
    source: t('filePreviewSource'),
    copy: t('filePreviewCopy'),
    copied: t('filePreviewCopied'),
    search: t('filePreviewSearch'),
    searchPlaceholder: t('filePreviewSearchPlaceholder'),
    noMatches: t('filePreviewNoMatches'),
    matchCount: t('filePreviewMatchCount'),
    previous: t('filePreviewPrevious'),
    next: t('filePreviewNext'),
    play: t('filePreviewPlay'),
    pause: t('filePreviewPause'),
    mute: t('filePreviewMute'),
    unmute: t('filePreviewUnmute'),
    volume: t('filePreviewVolume'),
    playbackRate: t('filePreviewPlaybackRate'),
    fullscreen: t('filePreviewFullscreen'),
    sheetLabel: t('filePreviewSheetLabel'),
    slideLabel: t('filePreviewSlideLabel'),
    slideCount: t('filePreviewSlideCount'),
    sheetCount: t('filePreviewSheetCount'),
    unsupportedSheet: t('filePreviewUnsupportedSheet'),
    archiveEntries: t('filePreviewArchiveEntries'),
    archiveTruncated: t('filePreviewArchiveTruncated'),
    archiveTotalSize: t('filePreviewArchiveTotalSize'),
    rowsTruncated: t('filePreviewRowsTruncated'),
    columnsTruncated: t('filePreviewColumnsTruncated'),
    corruptFileHint: t('filePreviewCorruptFileHint'),
    parserUnavailableHint: t('filePreviewParserUnavailableHint'),
    imageDimensions: t('filePreviewImageDimensions'),
    sizeLabel: t('sizeHeader'),
    typeLabel: t('filePreviewTypeLabel'),
    modifiedLabel: t('modifiedHeader'),
    linesLabel: t('filePreviewLinesLabel'),
    wordsLabel: t('filePreviewWordsLabel'),
    charactersLabel: t('filePreviewCharactersLabel'),
    kind: {
      folder: t('filePreviewKindFolder'),
      image: t('filePreviewKindImage'),
      video: t('filePreviewKindVideo'),
      audio: t('filePreviewKindAudio'),
      pdf: t('filePreviewKindPdf'),
      word: t('filePreviewKindWord'),
      spreadsheet: t('filePreviewKindSpreadsheet'),
      presentation: t('filePreviewKindPresentation'),
      archive: t('filePreviewKindArchive'),
      text: t('filePreviewKindText'),
      markdown: t('filePreviewKindMarkdown'),
      code: t('filePreviewKindCode'),
      unsupported: t('filePreviewKindUnsupported'),
    },
  };
}
