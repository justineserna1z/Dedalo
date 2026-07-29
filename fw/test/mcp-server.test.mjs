import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  handleMcpMessage,
  dispatchTool,
  MCP_TOOLS,
  mcpHelp,
} from '../lib/mcp-server.mjs';
import { makeTmpRoot, cleanupRoot, makeTestParams, makeTestDb } from '../test-utils/helpers.mjs';

const FW = join(dirname(fileURLToPath(import.meta.url)), '..', 'fw.mjs');

test('mcpHelp lista tools fw_*', () => {
  const h = mcpHelp();
  assert.equal(h.exitCode, 0);
  assert.ok(h.json.tools.includes('fw_lessons_search'));
  assert.ok(h.json.tools.includes('fw_task_close'));
  assert.equal(MCP_TOOLS.length, 4);
});

test('handleMcpMessage: initialize + tools/list', async () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    const db = makeTestDb(params);
    const ctx = { db, params, root };

    const init = await handleMcpMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, ctx);
    assert.equal(init.result.serverInfo.name, 'dedalo-fw');

    const list = await handleMcpMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, ctx);
    assert.equal(list.result.tools.length, 4);

    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('dispatchTool: fw_lesson_add + fw_lessons_search + fw_status', async () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    const db = makeTestDb(params);
    const ctx = { db, params, root };

    const add = await dispatchTool('fw_lesson_add', { text: 'patron mcp test', kind: 'pattern' }, ctx);
    assert.equal(add.isError, false);
    const addJson = JSON.parse(add.content[0].text);
    assert.ok(addJson.id);

    const search = await dispatchTool('fw_lessons_search', { query: 'patron mcp' }, ctx);
    const searchJson = JSON.parse(search.content[0].text);
    assert.ok(searchJson.results.length >= 1);

    const st = await dispatchTool('fw_status', {}, ctx);
    const stJson = JSON.parse(st.content[0].text);
    assert.ok(Array.isArray(stJson.lessons));

    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('handleMcpMessage: tool desconocida → error RPC', async () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    const db = makeTestDb(params);
    const reply = await handleMcpMessage({
      jsonrpc: '2.0',
      id: 9,
      method: 'tools/call',
      params: { name: 'no_existe', arguments: {} },
    }, { db, params, root });
    assert.ok(reply.error);
    assert.match(reply.error.message, /desconocida/);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('fw mcp --json: lista tools sin bloquear', async () => {
  const root = makeTmpRoot();
  try {
    const proc = spawn(process.execPath, [FW, 'mcp', '--json', '--root', root], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    proc.stdout.on('data', (c) => { out += c; });
    const code = await new Promise((resolve) => proc.on('close', resolve));
    assert.equal(code, 0);
    const json = JSON.parse(out.trim());
    const names = json.tools.map((t) => (typeof t === 'string' ? t : t.name));
    assert.ok(names.includes('fw_status'));
  } finally {
    cleanupRoot(root);
  }
});
