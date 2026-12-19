import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(testDir, "..");
const skillsRoot = path.join(repoRoot, "skills");

function createHarness() {
  const root = mkdtempSync(path.join(os.tmpdir(), "sdkwork-drive-skills-"));
  const bridge = path.join(root, "bridge.mjs");
  const capture = path.join(root, "requests.jsonl");
  writeFileSync(bridge, [
    "import { appendFileSync } from 'node:fs'",
    "const chunks = []",
    "for await (const chunk of process.stdin) chunks.push(chunk)",
    "const request = JSON.parse(Buffer.concat(chunks).toString('utf8'))",
    "if (process.env.SKILL_TEST_CAPTURE) appendFileSync(process.env.SKILL_TEST_CAPTURE, JSON.stringify(request) + '\\n')",
    "const operationId = request.target.operationId",
    "const ok = (result) => process.stdout.write(JSON.stringify({ protocolVersion: '1.0', requestId: request.requestId, status: 'ok', result }))",
    "const node = (id, name) => ({ id, spaceId: 'space-1', parentNodeId: 'folder-1', nodeType: 'file', nodeName: name, lifecycleStatus: 'active', version: '1', contentType: 'application/pdf', contentTypeGroup: 'document', contentLength: '42', fileExtension: 'pdf', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z' })",
    "if (process.env.SKILL_TEST_MODE === 'auth-required') {",
    "  process.stdout.write(JSON.stringify({ protocolVersion: '1.0', requestId: request.requestId, status: 'auth-required', error: { code: 'iam.login_required', message: 'Sign in to continue.', retryable: false } }))",
    "} else if (operationId === 'search.list') {",
    "  const second = request.input.query.cursor === 'next'",
    "  ok({ items: [second ? node('node-2', 'appendix.pdf') : node('node-1', 'report.pdf')], pageInfo: second ? { mode: 'cursor', hasMore: false } : { mode: 'cursor', hasMore: true, nextCursor: 'next' } })",
    "} else if (operationId === 'nodes.retrieve') {",
    "  if (request.input.path.nodeId === 'folder-1') ok({ id: 'folder-1', spaceId: 'space-1', nodeType: 'folder', nodeName: 'Reports', lifecycleStatus: 'active', version: '1', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z' })",
    "  else ok(node(request.input.path.nodeId, 'report.pdf'))",
    "} else if (operationId === 'nodes.downloadUrls.retrieve') {",
    "  ok({ downloadUrl: 'https://download.example.test/signed', signedSourceUrl: 'https://source.example.test/signed', expiresAtEpochMs: '1767225600000', method: 'GET' })",
    "} else {",
    "  process.stdout.write(JSON.stringify({ protocolVersion: '1.0', requestId: request.requestId, status: 'failed', error: { code: 'test.unexpected_operation', message: 'Unexpected operation.', retryable: false } }))",
    "}",
    "",
  ].join("\n"), "utf8");
  return { root, bridge, capture };
}

function run(harness, skill, input, extraEnv = {}) {
  return spawnSync(process.execPath, [path.join(skillsRoot, skill, "scripts", "run.mjs")], {
    cwd: repoRoot,
    encoding: "utf8",
    input: JSON.stringify(input),
    env: {
      ...process.env,
      SDKWORK_CAPABILITY_BIN: harness.bridge,
      SKILL_TEST_CAPTURE: harness.capture,
      ...extraEnv,
    },
    windowsHide: true,
  });
}

function captured(harness) {
  return readFileSync(harness.capture, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
}

function output(result) {
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
}

test("cloud-file-search maps query fields and follows service pages to the requested limit", () => {
  const harness = createHarness();
  try {
    const response = output(run(harness, "cloud-file-search", {
      query: " quarterly report ",
      spaceId: "space-1",
      pageSize: 1,
      limit: 2,
    }));
    assert.equal(response.status, "ok");
    assert.equal(response.result.items.length, 2);
    assert.equal(response.result.complete, true);
    assert.equal(response.result.items[0].nodeName, "report.pdf");
    const requests = captured(harness);
    assert.equal(requests.length, 2);
    assert.ok(requests.every((request) => request.target.operationId === "search.list"));
    assert.equal(requests[0].input.query.q, "quarterly report");
    assert.equal(requests[0].input.query.spaceId, "space-1");
    assert.equal(requests[0].input.query.pageSize, "1");
    assert.equal(requests[1].input.query.cursor, "next");
    assert.equal(requests[0].target.sdk, "@sdkwork/drive-app-sdk");
    assert.equal(Object.hasOwn(requests[0], "idempotencyKey"), false);
    assert.equal(Object.hasOwn(requests[0].input.query, "user_id"), false);

    const limited = output(run(harness, "cloud-file-search", {
      query: "quarterly report",
      limit: 1,
    }));
    assert.equal(limited.status, "ok");
    assert.equal(limited.result.complete, false);
    assert.equal(limited.result.returned, 1);
  } finally {
    rmSync(harness.root, { recursive: true, force: true });
  }
});

test("cloud-file-download verifies the file, maps TTL, and returns the temporary link", () => {
  const harness = createHarness();
  try {
    const response = output(run(harness, "cloud-file-download", {
      nodeId: "node-42",
      ttlSeconds: 120,
    }));
    assert.equal(response.status, "ok");
    assert.equal(response.result.file.nodeType, "file");
    assert.equal(response.result.download.url, "https://download.example.test/signed");
    assert.equal(response.result.download.expiresAtEpochMs, "1767225600000");
    const requests = captured(harness);
    assert.deepEqual(requests.map((request) => request.target.operationId), [
      "nodes.retrieve",
      "nodes.downloadUrls.retrieve",
    ]);
    assert.equal(requests[0].input.path.nodeId, "node-42");
    assert.equal(requests[1].input.query.requestedTtlSeconds, 120);

    const folder = output(run(harness, "cloud-file-download", { nodeId: "folder-1" }));
    assert.equal(folder.status, "invalid-input");
    assert.equal(folder.error.code, "drive.not_a_file");
    assert.equal(captured(harness).filter((request) => request.target.operationId === "nodes.downloadUrls.retrieve").length, 1);
  } finally {
    rmSync(harness.root, { recursive: true, force: true });
  }
});

test("drive capabilities propagate sign-in requirements without retrying or fabricating data", () => {
  const harness = createHarness();
  try {
    const search = output(run(harness, "cloud-file-search", { query: "report" }, { SKILL_TEST_MODE: "auth-required" }));
    assert.equal(search.status, "auth-required");
    assert.equal(search.error.code, "iam.login_required");
    assert.equal(captured(harness).length, 1);

    const download = output(run(harness, "cloud-file-download", { nodeId: "node-42" }, { SKILL_TEST_MODE: "auth-required" }));
    assert.equal(download.status, "auth-required");
    assert.equal(Object.hasOwn(download, "result"), false);
  } finally {
    rmSync(harness.root, { recursive: true, force: true });
  }
});

test("every drive skill ships an executable run script and request contract", () => {
  const skills = readdirSync(skillsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  assert.ok(skills.length >= 2);
  for (const name of skills) {
    const skillDir = path.join(skillsRoot, name);
    const script = path.join(skillDir, "scripts", "run.mjs");
    assert.ok(existsSync(script), `${name} must ship scripts/run.mjs`);
    assert.ok(existsSync(path.join(skillDir, "references", "request-contract.md")), `${name} must ship references/request-contract.md`);
    const instructions = readFileSync(path.join(skillDir, "SKILL.md"), "utf8");
    assert.match(instructions, /scripts\/run\.mjs/u, `${name} must document its executable entrypoint`);
    assert.match(instructions, /references\/request-contract\.md/u, `${name} must reference its request contract`);
    const help = spawnSync(process.execPath, [script, "--help"], { encoding: "utf8", windowsHide: true });
    assert.equal(help.status, 0, help.stderr || help.stdout);
    assert.match(help.stdout, /JSON/u);
  }
});
