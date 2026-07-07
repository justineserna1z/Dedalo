import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { loadParams, openDb } from '../lib/db.mjs';
import { configCmd, taskStart, taskClose, reviewAdd, status } from '../lib/telemetry.mjs';
import { makeTmpRoot, cleanupRoot } from './helpers.mjs';

test('taskClose + status: camino feliz — telemetría agregada correctamente', () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    params.dataDir = join(root, 'data');
    const db = openDb(params);
    taskClose(db, { task: 'T1', tipo: 'feature', clase: 'estandar', modelo: 'sonnet', resultado: 'aprobado', dur: '30', est: '30' });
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
