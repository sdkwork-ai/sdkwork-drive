import type { DriveBackendSdkClient } from 'sdkwork-drive-pc-admin-core';
import type { DriveFileAdminView } from '../types/driveOperationsAdminTypes';
import {
  normalizeBackendOffsetListPage,
  type BackendOffsetListWire,
} from '../utils/normalizeBackendOffsetListPage';
import type {
  SpaceBrowserDataSource,
  SpaceBrowserListQuery,
  SpaceBrowserNode,
  SpaceBrowserNodeType,
} from './types';

/** Upper bound the backend accepts for one admin file page. */
const SPACE_BROWSER_PAGE_SIZE = 200;

const NODE_TYPES: ReadonlySet<string> = new Set([
  'file',
  'folder',
  'shortcut',
  'virtual_reference',
]);

function normalizeNodeType(value: string): SpaceBrowserNodeType {
  return NODE_TYPES.has(value) ? (value as SpaceBrowserNodeType) : 'file';
}

function mapNode(record: DriveFileAdminView): SpaceBrowserNode {
  return {
    id: record.id,
    spaceId: record.spaceId,
    spaceName: record.spaceName,
    spaceType: record.spaceType,
    parentNodeId: record.parentNodeId,
    nodeType: normalizeNodeType(record.nodeType),
    nodeName: record.nodeName,
    filePath: record.filePath,
    fileExtension: record.fileExtension,
    contentType: record.contentType,
    contentTypeGroup: record.contentTypeGroup,
    contentLength: record.contentLength,
    lifecycleStatus: record.lifecycleStatus,
    version: record.version,
    ownerSubjectType: record.ownerSubjectType,
    ownerSubjectId: record.ownerSubjectId,
    createdBy: record.createdBy,
    updatedBy: record.updatedBy,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

/**
 * Admin backend adapter for the space browser.
 *
 * The workspace hierarchy filter is `at_root` / `parent_node_id`: an omitted
 * pair lists the whole space (used only while searching), `at_root` lists the
 * space root, and `parent_node_id` lists one folder's children. Routing the
 * query through the generic `DriveBackendSdkClient.request` keeps the
 * generated SDK's operation metadata as the single source of the HTTP surface.
 */
export function createSpaceBrowserDataSource({
  backendSdkClient,
}: {
  backendSdkClient: DriveBackendSdkClient;
}): SpaceBrowserDataSource {
  return {
    async listNodes(query: SpaceBrowserListQuery) {
      // Only send the hierarchy filter that actually applies: an explicit
      // `parent_node_id: undefined` property would still be an own key on the
      // request object, and a future transport could serialize it as empty.
      const requestQuery: Record<string, string | number | boolean> = {
        space_id: query.spaceId,
        lifecycle_status: query.lifecycleStatus ?? 'active',
        page_size: query.pageSize ?? SPACE_BROWSER_PAGE_SIZE,
      };
      if (query.parentNodeId) {
        requestQuery.parent_node_id = query.parentNodeId;
      }
      if (query.atRoot) {
        requestQuery.at_root = true;
      }
      if (query.nodeType) {
        requestQuery.node_type = query.nodeType;
      }
      if (query.contentTypeGroup) {
        requestQuery.content_type_group = query.contentTypeGroup;
      }
      if (query.keyword) {
        requestQuery.keyword = query.keyword;
      }
      if (query.pageToken) {
        requestQuery.cursor = query.pageToken;
      }

      const payload = await backendSdkClient.request<BackendOffsetListWire<DriveFileAdminView>>({
        operationId: 'files.admin.list',
        query: requestQuery,
        signal: query.signal,
      });
      const page = normalizeBackendOffsetListPage(payload);
      return {
        items: page.items.map(mapNode),
        total: page.total,
        nextPageToken: page.pageInfo?.nextCursor ?? undefined,
      };
    },
  };
}
