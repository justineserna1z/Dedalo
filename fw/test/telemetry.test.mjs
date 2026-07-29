import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { loadParams, openDb, migrateTasksSchema } from '../lib/db.mjs';
import { configCmd, taskStart, taskClose, reviewAdd, status, computeCostUsd } from '../lib/telemetry.mjs';
import { makeTmpRoot, cleanupRoot } from '../test-utils/helpers.mjs';

test('taskClose + status: camino feliz — telemetría agregada correctamente', () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    params.dataDir = join(root, 'data');
    const db = openDb(params);
    taskClose(db, root, params, { task: 'T1', tipo: 'feature', clase: 'estandar', modelo: 'sonnet', resultado: 'aprobado', dur: '30', est: '30' });
    const result = status(db);
    assert.equal(result.exitCode, 0);
    assert.equal(result.json.tasks[0].n, 1);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('configCmd telemetry: valor inválido devuelve exitCode 1 (uso)', () => {
  const root = makeTmpRoot();
  try {
    const result = configCmd(root, ['telemetry', 'no-existe']);
    assert.equal(result.exitCode, 1);
  } finally {
    cleanupRoot(root);
  }
});

test('taskStart + configCmd: config.json vacío (sin .framework previo) — degradación no fatal', () => {
  const root = makeTmpRoot();
  try {
    const started = taskStart(root, { task: 'DEMO-1' });
    assert.equal(started.exitCode, 0);
    const result = configCmd(root, []);
    assert.equal(result.json._open_task.task, 'DEMO-1');
  } finally {
    cleanupRoot(root);
  }
});

test('reviewAdd: camino feliz', () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    params.dataDir = join(root, 'data');
    const db = openDb(params);
    const result = reviewAdd(db, { task: '1', severidad: 'critica', categoria: 'tenant-leak' }, 'detalle de prueba');
    assert.equal(result.exitCode, 0);
    assert.ok(result.json.id > 0);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('migrateTasksSchema: idempotente sobre DB con filas existentes', () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    params.dataDir = join(root, 'data');
    const db = openDb(params);
    db.prepare(`INSERT INTO tasks (ts, task, resultado) VALUES (?, ?, ?)`).run('2026-01-01', 'OLD', 'aprobado');
    migrateTasksSchema(db);
    migrateTasksSchema(db);
    const row = db.prepare('SELECT tokens_in, tokens_out, costo_usd, costo_estimado FROM tasks WHERE task=?').get('OLD');
    assert.equal(row.tokens_in, null);
    assert.equal(row.costo_estimado, 0);
    const count = db.prepare('SELECT COUNT(*) n FROM tasks').get().n;
    assert.equal(count, 1);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('taskClose manual: calcula costo con precio presente (glm-5.2)', () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    params.dataDir = join(root, 'data');
    const db = openDb(params);
    const result = taskClose(db, root, params, {
      task: 'COST-1', tipo: 'feature', clase: 'estandar', modelo: 'glm-5.2',
      resultado: 'aprobado', 'tokens-in': '1000000', 'tokens-out': '1000000',
    });
    assert.ok(Math.abs(result.json.costo_usd - 5.8) < 0.001);
    const row = db.prepare('SELECT costo_usd, costo_estimado FROM tasks WHERE task=?').get('COST-1');
    assert.ok(Math.abs(row.costo_usd - 5.8) < 0.001);
    assert.equal(row.costo_estimado, 0);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('taskClose manual: costo NULL sin precio en models.json', () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    params.dataDir = join(root, 'data');
    const db = openDb(params);
    const result = taskClose(db, root, params, {
      task: 'COST-2', tipo: 'feature', clase: 'estandar', modelo: 'claude-sonnet-5',
      resultado: 'aprobado', 'tokens-in': '5000', 'tokens-out': '1000',
    });
    assert.equal(result.json.costo_usd, null);
    assert.match(result.human, /desconocido/);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('taskClose sin tokens ni ventana: reporta claro, no estima por default', () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    params.dataDir = join(root, 'data');
    const db = openDb(params);
    const result = taskClose(db, root, params, {
      task: 'DUMMY-8', tipo: 'test', clase: 'estandar', modelo: 'cursor-agent',
      resultado: 'aprobado', dur: '5',
    });
    assert.equal(result.json.tokens_in, null);
    assert.equal(result.json.costo_estimado, 0);
    assert.match(result.human, /no capturados/);
    assert.match(result.json.import_note, /sin ventana/);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('computeCostUsd: null si precio ausente', () => {
  assert.equal(computeCostUsd('claude-sonnet-5', 1000, 500), null);
  assert.equal(computeCostUsd('glm-5.2', 1_000_000, 0), 1.40);
});
