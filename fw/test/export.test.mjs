import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openDb } from '../lib/db.mjs';
import { exportDb, rebuildFromExport, getExportDir, LESSON_COLUMNS, TASK_COLUMNS } from '../lib/export.mjs';
import { makeTmpRoot, cleanupRoot, makeTestParams } from '../test-utils/helpers.mjs';

function seedDb(db) {
  const ts = new Date().toISOString();
  db.prepare(`INSERT INTO lessons (id,ts,kind,text,source,floor,weight,last_used,embedding) VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(1, ts, 'constraint', 'nunca hardcodear secretos', 'manual', 0.45, 1.0, null, Buffer.alloc(4));
  db.prepare(`INSERT INTO lessons (id,ts,kind,text,source,floor) VALUES (?,?,?,?,?,?)`)
    .run(2, ts, 'pattern', 'Fable 5, despedida', 'canario', 0.1);
  db.prepare(`INSERT INTO tasks (id,ts,task,tipo,clase,resultado) VALUES (?,?,?,?,?,?)`)
    .run(1, ts, 'T1', 'feature', 'critica', 'aprobado');
}

test('export → rebuild: round-trip preserva filas y columnas (sin embedding)', () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    const exportDir = getExportDir(root, params);
    const db = openDb(params);
    seedDb(db);

    const exported = exportDb(db, exportDir);
    assert.equal(exported.lessons, 2);
    assert.equal(exported.tasks, 1);

    const lessonsRaw = readFileSync(join(exportDir, 'lessons.jsonl'), 'utf8');
    assert.ok(!lessonsRaw.includes('embedding'), 'lessons.jsonl no debe contener embedding');

    db.close();

    const rebuilt = rebuildFromExport(exportDir, params, { force: true });
    assert.equal(rebuilt.lessons, 2);
    assert.equal(rebuilt.tasks, 1);

    const db2 = openDb(params);
    const lessons = db2.prepare(`SELECT ${LESSON_COLUMNS.join(', ')} FROM lessons ORDER BY id`).all();
    const tasks = db2.prepare(`SELECT ${TASK_COLUMNS.join(', ')} FROM tasks ORDER BY id`).all();
    assert.equal(lessons.length, 2);
    assert.equal(lessons[0].text, 'nunca hardcodear secretos');
    assert.equal(lessons[1].text, 'Fable 5, despedida');
    assert.equal(tasks[0].task, 'T1');

    const emb = db2.prepare('SELECT embedding FROM lessons WHERE id=1').get();
    assert.equal(emb.embedding, null);
    db2.close();
  } finally {
    cleanupRoot(root);
  }
});

test('rebuild: DB con lecciones → exit 3 sin --force', () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    const exportDir = getExportDir(root, params);
    const db = openDb(params);
    seedDb(db);
    exportDb(db, exportDir);
    db.close();

    const result = rebuildFromExport(exportDir, params, { force: false });
    assert.equal(result.exitCode, 3);
    assert.match(result.human, /ya tiene/);
  } finally {
    cleanupRoot(root);
  }
});

test('rebuild --force: crea backup .bak antes de reemplazar', () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    const exportDir = getExportDir(root, params);
    const db = openDb(params);
    seedDb(db);
    exportDb(db, exportDir);
    db.close();

    const dbPath = join(params.dataDir, 'fw.db');
    assert.ok(existsSync(dbPath));

    rebuildFromExport(exportDir, params, { force: true });
    assert.ok(existsSync(`${dbPath}.bak`));
  } finally {
    cleanupRoot(root);
  }
});
