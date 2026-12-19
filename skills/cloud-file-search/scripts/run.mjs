#!/usr/bin/env node
import process from 'node:process'

import { emitResponse, invokeCapability, localError, readJsonInput } from './lib/capability-bridge.mjs'

const SDK = '@sdkwork/drive-app-sdk'
const ALLOWED = ['query', 'spaceId', 'pageSize', 'limit']

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function normalizeNode(node) {
  return {
    id: node.id,
    spaceId: node.spaceId,
    ...(node.parentNodeId === undefined ? {} : { parentNodeId: node.parentNodeId }),
    nodeType: node.nodeType,
    nodeName: node.nodeName,
    lifecycleStatus: node.lifecycleStatus,
    version: node.version,
    ...(node.contentType === undefined ? {} : { contentType: node.contentType }),
    ...(node.contentTypeGroup === undefined ? {} : { contentTypeGroup: node.contentTypeGroup }),
    ...(node.contentLength === undefined ? {} : { contentLength: node.contentLength }),
    ...(node.fileExtension === undefined ? {} : { fileExtension: node.fileExtension }),
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
  }
}

async function main() {
  if (process.argv.includes('--help')) {
    process.stdout.write('Searches accessible Drive nodes. Reads one JSON object on stdin; see references/request-contract.md.\n')
    return
  }
  let raw
  try {
    raw = await readJsonInput()
  } catch {
    emitResponse(localError('invalid-input', 'protocol.invalid_json', 'Standard input must be one JSON object.'))
    return
  }
  if (!object(raw)) {
    emitResponse(localError('invalid-input', 'drive.input_must_be_object', 'Standard input must be one JSON object.'))
    return
  }
  for (const key of Object.keys(raw)) {
    if (!ALLOWED.includes(key)) {
      emitResponse(localError('invalid-input', 'drive.unknown_field', `Unknown input field: ${key}`, false, { field: key }))
      return
    }
  }
  if (typeof raw.query !== 'string' || raw.query.trim() === '') {
    emitResponse(localError('invalid-input', 'drive.query_required', 'query must be a non-empty string.', false, { field: 'query' }))
    return
  }
  if (raw.spaceId !== undefined && (typeof raw.spaceId !== 'string' || raw.spaceId.trim() === '')) {
    emitResponse(localError('invalid-input', 'drive.invalid_space_id', 'spaceId must be a non-empty string.', false, { field: 'spaceId' }))
    return
  }
  for (const field of ['pageSize', 'limit']) {
    if (raw[field] !== undefined && (!Number.isInteger(raw[field]) || raw[field] < 1 || raw[field] > 200)) {
      emitResponse(localError('invalid-input', 'drive.invalid_field', `${field} must be an integer from 1 to 200.`, false, { field }))
      return
    }
  }

  const limit = raw.limit ?? 20
  const pageSize = Math.min(raw.pageSize ?? 50, limit)
  const items = []
  const seen = new Set()
  let cursor
  let lastRequestId
  let hasMore = false
  let incompletePage = false
  for (let page = 0; page < 100 && items.length < limit; page += 1) {
    const response = await invokeCapability({
      sdk: SDK,
      operationId: 'search.list',
      input: {
        query: {
          q: raw.query.trim(),
          ...(raw.spaceId === undefined ? {} : { spaceId: raw.spaceId.trim() }),
          pageSize: String(pageSize),
          ...(cursor === undefined ? {} : { cursor }),
        },
      },
    })
    if (response.status !== 'ok') {
      emitResponse(response)
      return
    }
    lastRequestId = response.requestId
    const result = response.result
    if (!object(result) || !Array.isArray(result.items)) {
      emitResponse(localError('failed', 'drive.invalid_search_response', 'The search response was invalid.'))
      return
    }
    for (const node of result.items) {
      if (items.length >= limit) break
      if (!object(node) || typeof node.id !== 'string' || seen.has(node.id)) continue
      if (!['file', 'folder', 'shortcut', 'virtual_reference'].includes(node.nodeType)) {
        emitResponse(localError('failed', 'drive.invalid_search_response', 'The search response contained an invalid node.'))
        return
      }
      seen.add(node.id)
      items.push(normalizeNode(node))
    }
    hasMore = result.pageInfo?.hasMore === true
    incompletePage = result.incompletePage === true
    if (items.length >= limit || !hasMore) break
    const next = result.pageInfo?.nextCursor
    if (typeof next !== 'string' || next === '' || next === cursor) {
      emitResponse(localError('failed', 'drive.invalid_search_response', 'The search cursor was invalid.'))
      return
    }
    cursor = next
  }
  emitResponse({
    protocolVersion: '1.0',
    requestId: lastRequestId,
    status: 'ok',
    result: {
      query: raw.query.trim(),
      items,
      returned: items.length,
      limit,
      complete: !hasMore && !incompletePage,
      incompletePage,
    },
  })
}

main().catch(() => {
  emitResponse(localError('failed', 'drive.search_failed', 'The cloud file search script could not complete.'))
})
