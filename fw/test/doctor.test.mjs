import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import {
  doctor,
  checkNodeSqlite,
  checkOllamaReachable,
  nodeVersionOk,
  modelPresentInTags,
} from '../lib/doctor.mjs';
import { loadParams } from '../lib/db.mjs';
import { makeTmpRoot, cleanupRoot } from '../test-utils/helpers.mjs';

const okCheck = (name) => ({ name, status: 'ok', detail: 'ok', fix: null });
const warnCheck = (name, detail, fix) => ({ name, status: 'warn', detail, fix });

test('nodeVersionOk: >= 22.5', () => {
  assert.equal(nodeVersionOk('v22.5.0'), true);
  assert.equal(nodeVersionOk('v24.0.0'), true);
  assert.equal(nodeVersionOk('v22.4.9'), false);
});

test('modelPresentInTags: detecta modelo con o sin tag', () => {
  const tags = { models: [{ name: 'embeddinggemma:latest' }] };
  assert.equal(modelPresentInTags(tags, 'embeddinggemma'), true);
  assert.equal(modelPresentInTags(tags, 'other'), false);
});

test('checkOllamaReachable: puerto muerto → warn sin colgar', async () => {
  const t0 = Date.now();
  const result = await checkOllamaReachable('http://127.0.0.1:1', 500);
  assert.equal(result.status, 'warn');
  assert.ok(Date.now() - t0 < 3000, 'debe respetar el timeout');
});

test('doctor: camino feliz con dependencias simuladas', async () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    const result = await doctor(root, params, {
      checkNode: () => Promise.resolve(okCheck('node')),
      checkGitFn: () => Promise.resolve(okCheck('git')),
      checkOllamaFn: () => Promise.resolve(okCheck('ollama')),
      checkEmbedFn: () => Promise.resolve(okCheck('embed_model')),
      checkEmbedDimsFn: () => Promise.resolve(okCheck('embed_dims')),
      checkPwshFn: () => Promise.resolve(okCheck('powershell')),
      checkGpuFn: () => Promise.resolve(okCheck('gpu')),
    });
    assert.equal(result.exitCode, 0);
    assert.equal(result.json.ok, true);
    assert.equal(result.human, '✓ preflight OK (7/7)');
    assert.equal(result.json.checks.length, 7);
  } finally {
    cleanupRoot(root);
  }
});

test('doctor: degradación con Ollama caído', async () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    params.embed = { ...params.embed, ollama_url: 'http://127.0.0.1:1' };
    params.doctor = { ...params.doctor, ollama_timeout_ms: 500 };

    const result = await doctor(root, params, {
      checkNode: () => Promise.resolve(okCheck('node')),
      checkGitFn: () => Promise.resolve(okCheck('git')),
      checkOllamaFn: () => checkOllamaReachable(params.embed.ollama_url, params.doctor.ollama_timeout_ms),
      checkEmbedFn: () => Promise.resolve(warnCheck('embed_model', 'sin Ollama', 'ollama serve')),
      checkEmbedDimsFn: () => Promise.resolve(okCheck('embed_dims')),
      checkPwshFn: () => Promise.resolve(okCheck('powershell')),
      checkGpuFn: () => Promise.resolve(okCheck('gpu')),
    });
    assert.equal(result.exitCode, 2);
    assert.equal(result.json.ok, false);
    const ollama = result.json.checks.find((c) => c.name === 'ollama');
    assert.equal(ollama.status, 'warn');
    assert.match(result.human, /✗/);
  } finally {
    cleanupRoot(root);
  }
});

test('checkNodeSqlite: versión insuficiente → fatal', async () => {
  const result = await checkNodeSqlite({ version: 'v20.0.0', importSqlite: () => import('node:sqlite') });
  assert.equal(result.status, 'fatal');
});
