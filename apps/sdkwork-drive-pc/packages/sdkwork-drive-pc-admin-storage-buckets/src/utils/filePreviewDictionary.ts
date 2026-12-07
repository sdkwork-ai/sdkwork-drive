/**
 * 预览字典映射已上移到 `sdkwork-drive-pc-commons`。
 *
 * bucket 管理端与 drive 控制台读同一份 `drive/commons` 字典、挂同一批预览组件，
 * 映射留在功能包里就会出现两份需要同步维护的 key 表。这里只保留原有的导入路径。
 */
export {
  buildFilePreviewLabels,
  type DriveDictionaryTranslate as StorageDictionaryTranslate,
} from 'sdkwork-drive-pc-commons';
