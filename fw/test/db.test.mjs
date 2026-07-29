import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadParams, openDb, readConfig, writeConfig } from '../lib/db.mjs';
import { makeTmpRoot, cleanupRoot } from '../test-utils/helpers.mjs';

test('loadParams: camino feliz — defaults + override de proyecto', () => {
  const root = makeTmpRoot();
  try {
    mkdirSync(join(root, '.framework'), { recursive: true });
    writeFileSync(join(root, '.framework', 'config.json'), JSON.stringify({
      overrides: { lessons: { search_top_k: 9 } },
    }));
    const params = loadParams(root);
    assert.equal(params.lessons.search_top_k, 9);
    assert.equal(params.lessons.floor_constraint, 0.45); // default intacto
    assert.equal(params.embed.dims, 256);
  } finally {
    cleanupRoot(root);
  }
});

test('loadParams: degradación — config.json ilegible lanza error DATA_ERROR', () => {
  const root = makeTmpRoot();
  try {
    mkdirSync(join(root, '.framework'), { recursive: true });
    writeFileSync(join(root, '.framework', 'config.json'), '{ esto no es json');
    assert.throws(() => readConfig(root), /ilegible/);
  } finally {
    cleanupRoot(root);
  }
});

test('openDb: crea schema y persiste entre aperturas', () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    params.dataDir = join(root, 'data');
    const db = openDb(params);
    db.prepare(`INSERT INTO lessons (ts,kind,text,source,floor) VALUES (?,?,?,?,?)`)
      .run(new Date().toISOString(), 'pattern', 'texto de prueba', 'manual', 0.1);
    db.close();
    const db2 = openDb(params);
    const rows = db2.prepare('SELECT * FROM lessons').all();
    assert.equal(rows.length, 1);
    db2.close();
  } finally {
    cleanupRoot(root);
  }
});

test('writeConfig/readConfig roundtrip', () => {
  const root = makeTmpRoot();
  try {
    writeConfig(root, { foo: 'bar' });
    assert.deepEqual(readConfig(root), { foo: 'bar' });
  } finally {
    cleanupRoot(root);
  }
});
