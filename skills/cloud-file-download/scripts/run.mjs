#!/usr/bin/env node
import process from 'node:process'

import { emitResponse, invokeCapability, localError, readJsonInput } from './lib/capability-bridge.mjs'

const SDK = '@sdkwork/drive-app-sdk'
const ALLOWED = ['nodeId', 'ttlSeconds']

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

async function main() {
  if (process.argv.includes('--help')) {
    process.stdout.write('Returns a temporary download link for one existing Drive file. Reads one JSON object on stdin.\n')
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
  if (typeof raw.nodeId !== 'string' || raw.nodeId.trim() === '') {
    emitResponse(localError('invalid-input', 'drive.node_id_required', 'nodeId must be a non-empty string.', false, { field: 'nodeId' }))
    return
  }
  if (raw.ttlSeconds !== undefined && (!Number.isInteger(raw.ttlSeconds) || raw.ttlSeconds < 30 || raw.ttlSeconds > 300)) {
    emitResponse(localError('invalid-input', 'drive.invalid_ttl', 'ttlSeconds must be an integer from 30 to 300.', false, { field: 'ttlSeconds' }))
    return
  }
  const nodeId = raw.nodeId.trim()
  const metadata = await invokeCapability({
    sdk: SDK,
    operationId: 'nodes.retrieve',
    input: { path: { nodeId } },
  })
  if (metadata.status !== 'ok') {
    emitResponse(metadata)
    return
  }
  const node = metadata.result
  if (!object(node) || node.id !== nodeId) {
    emitResponse(localError('failed', 'drive.invalid_node_response', 'The node response was invalid.'))
    return
  }
  if (node.nodeType !== 'file') {
    emitResponse(localError('invalid-input', 'drive.not_a_file', 'The selected node is not a file and cannot be downloaded by this skill.', false, { nodeType: node.nodeType ?? null }))
    return
  }
  if (node.lifecycleStatus !== 'active') {
    emitResponse(localError('invalid-input', 'drive.inactive_file', 'The selected file is not active and cannot be downloaded.', false, { lifecycleStatus: node.lifecycleStatus ?? null }))
    return
  }
  const link = await invokeCapability({
    sdk: SDK,
    operationId: 'nodes.downloadUrls.retrieve',
    input: {
      path: { nodeId },
      ...(raw.ttlSeconds === undefined ? {} : { query: { requestedTtlSeconds: raw.ttlSeconds } }),
    },
  })
  if (link.status !== 'ok') {
    emitResponse(link)
    return
  }
  const result = link.result
  if (!object(result) || typeof result.downloadUrl !== 'string' || result.downloadUrl.trim() === '' || typeof result.expiresAtEpochMs !== 'string') {
    emitResponse(localError('failed', 'drive.invalid_download_response', 'The download-link response was invalid.'))
    return
  }
  emitResponse({
    protocolVersion: '1.0',
    requestId: link.requestId,
    status: 'ok',
    result: {
      file: {
        id: node.id,
        spaceId: node.spaceId,
        nodeName: node.nodeName,
        nodeType: node.nodeType,
        lifecycleStatus: node.lifecycleStatus,
        ...(node.contentType === undefined ? {} : { contentType: node.contentType }),
        ...(node.contentLength === undefined ? {} : { contentLength: node.contentLength }),
        ...(node.fileExtension === undefined ? {} : { fileExtension: node.fileExtension }),
        ...(node.updatedAt === undefined ? {} : { updatedAt: node.updatedAt }),
      },
      download: {
        url: result.downloadUrl,
        ...(typeof result.signedSourceUrl === 'string' ? { fallbackUrl: result.signedSourceUrl } : {}),
        expiresAtEpochMs: result.expiresAtEpochMs,
        ...(typeof result.method === 'string' ? { method: result.method } : {}),
      },
    },
  })
}

main().catch(() => {
  emitResponse(localError('failed', 'drive.download_script_failed', 'The cloud file download script could not complete.'))
})
