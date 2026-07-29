import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { loadParams, openDb } from '../lib/db.mjs';
import { lessonAdd, lessonsSearch, embedPending } from '../lib/lessons.mjs';
import { makeTmpRoot, cleanupRoot } from '../test-utils/helpers.mjs';

function setup(root, { offline } = {}) {
  const params = loadParams(root);
  params.dataDir = join(root, 'data');
  if (offline) params.embed = { ...params.embed, ollama_url: 'http://127.0.0.1:1', timeout_ms: 500 };
  return { params, db: openDb(params) };
}

test('lessonAdd: camino feliz — guarda lección (con o sin embedding según disponibilidad de Ollama)', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root);
    const result = await lessonAdd(db, params, { text: 'nunca hardcodear secretos', kind: 'constraint', source: 'manual' });
    assert.ok(result.exitCode === 0 || result.exitCode === 2);
    assert.equal(result.json.kind, 'constraint');
    const row = db.prepare('SELECT * FROM lessons WHERE id=?').get(result.json.id);
    assert.equal(row.floor, params.lessons.floor_constraint);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessonAdd: uso inválido — texto vacío devuelve exitCode 1', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root);
    const result = await lessonAdd(db, params, { text: '' });
    assert.equal(result.exitCode, 1);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessonAdd + embedPending: degradación sin Ollama — guarda sin embedding, exitCode 2', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root, { offline: true });
    const added = await lessonAdd(db, params, { text: 'lección sin red', kind: 'pattern' });
    assert.equal(added.exitCode, 2);
    assert.equal(added.json.embedded, false);

    const pending = await embedPending(db, params);
    assert.equal(pending.exitCode, 2);
    assert.equal(pending.json.completed, 0);
    assert.equal(pending.json.total, 1);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessonsSearch: DB vacía — sin resultados, exitCode no fatal', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root, { offline: true });
    const result = await lessonsSearch(db, params, { query: 'algo que no existe' });
    assert.deepEqual(result.json.results, []);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});
