# SDKWork Drive PC Admin Operations

Backend admin UI for audit logs, maintenance sweeps, quota policy, labels, spaces, space file browsing, and download packages. Consumes `@sdkwork/drive-backend-sdk` through `sdkwork-drive-pc-admin-core`.

## Routes

| Section | Path |
| --- | --- |
| Audit | `/admin/audit` |
| Maintenance | `/admin/maintenance` |
| Quotas | `/admin/quotas` |
| Labels | `/admin/labels` |
| Spaces | `/admin/spaces` |
| Files | `/admin/files` |
| Download packages | `/admin/download-packages` |

## Space file browser

`SpaceFileBrowser` is the space-scoped, read-only file surface used by
`FilesAdminPage` (drive admin) and Cloud Router's storage center. It mirrors the
drive workspace layout — a content-type sidebar plus a searchable, sortable file
list — but renders exactly one space and never mutates it.

- Input: `{ space, dataSource }`. `dataSource` is the `SpaceBrowserDataSource`
  port; `createSpaceBrowserDataSource({ backendSdkClient })` is the drive
  backend adapter.
- Navigation: folders are opened with `parent_node_id`, the space root with
  `at_root=true`, and search omits both so it spans the whole space.
- Upload: an optional `uploader` port enables the upload button, drag-and-drop,
  per-file progress task list, and list refresh. The drive admin console passes
  its file service uploader; Cloud Router passes the unified
  `@sdkwork/drive-app-sdk` uploader. Without the port the browser is read-only.
- CRUD: an optional `actions` port enables new folder, rename, move, trash,
  restore, permanent delete, and file download. Operations the host does not
  provide are hidden; the admin backend plane is read-only, so host adapters
  call the Drive App API under the operator's own permissions. The sidebar also
  exposes the space trash (`lifecycle_status=trashed`) with restore and
  permanent-delete actions.
- Filters: the header carries the same 类型 / 修改时间 / 来源 chips as the drive
  workspace (same type buckets, date presets and custom range, creator scope).
  Filtering is applied to the loaded page exactly like drive; "load more"
  continues scanning, and the footer reports scanned/matching counts.
- Boundary: no router, app runtime, SDK client, or space selection inside the
  component; the host owns which space is open.

## SDK operations

- `auditEvents.list`
- `maintenance.jobs.list`, `maintenance.*.start`
- `quotas.retrieve`, `quotas.update`
- `labels.list`, `labels.create`, `labels.delete`
- `spaces.admin.list`
- `files.admin.list` (`parent_node_id` / `at_root` hierarchy filters)
- `downloadPackages.list`
