import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openDb } from '../lib/db.mjs';
import { toBlob } from '../lib/embed.mjs';
import {
  findDedupPairs, pickSurvivor, computeDecays, sleep,
} from '../lib/sleep.mjs';
import { makeTmpRoot, cleanupRoot, makeTestParams } from '../test-utils/helpers.mjs';

function makeVec(seed, noise = 0) {
  const v = new Float32Array(4);
  for (let i = 0; i < 4; i++) v[i] = seed + i * 0.01 + noise;
  const norm = Math.hypot(...v);
  return Float32Array.from(v, (x) => x / norm);
}

function dbHash(db) {
  const lessons = db.prepare('SELECT id,kind,text,floor,weight,embedding FROM lessons ORDER BY id').all();
  const tasks = db.prepare('SELECT id,task,resultado FROM tasks ORDER BY id').all();
  return createHash('sha256').update(JSON.stringify({ lessons, tasks })).digest('hex');
}

test('findDedupPairs + pickSurvivor: fusiona lecciones casi identicas', () => {
  const rows = [
    { id: 1, floor: 0.1, weight: 1.0, embedding: toBlob(makeVec(1.0)) },
    { id: 2, floor: 0.1, weight: 1.5, embedding: toBlob(makeVec(1.0, 0.001)) },
  ];
  const pairs = findDedupPairs(rows, 0.88);
  assert.equal(pairs.length, 1);
  assert.ok(pairs[0].sim >= 0.88);
  const { survivor, removed } = pickSurvivor(pairs[0].a, pairs[0].b);
  assert.equal(survivor.id, 2);
  assert.equal(removed.id, 1);
});

test('computeDecays: respeta floor de constraints', () => {
  const old = '2020-01-01T00:00:00.000Z';
  const rows = [{ id: 1, kind: 'constraint', floor: 0.45, weight: 2.0, last_used: old, ts: old }];
  const params = { sleep: { decay_tau_days: 30 } };
  const clock = () => new Date('2026-01-01').getTime();
  const decays = computeDecays(rows, params, clock);
  assert.ok(decays[0].new >= 0.45);
  assert.ok(decays[0].new < 2.0);
});

test('sleep --dry-run: no modifica la DB (hash identico)', async () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    const db = openDb(params);
    const ts = '2026-01-01T00:00:00.000Z';
    db.prepare('INSERT INTO lessons (ts,kind,text,floor,weight,embedding) VALUES (?,?,?,?,?,?)')
      .run(ts, 'pattern', 'leccion A', 0.1, 1.0, toBlob(makeVec(1.0)));
    db.prepare('INSERT INTO lessons (ts,kind,text,floor,weight,embedding) VALUES (?,?,?,?,?,?)')
      .run(ts, 'pattern', 'leccion B', 0.1, 1.2, toBlob(makeVec(1.0, 0.001)));

    const before = dbHash(db);
    const result = await sleep(root, params, db, { dryRun: true });
    const after = dbHash(db);
    assert.equal(before, after);
    assert.equal(result.json.dry_run, true);
    assert.ok(result.human.includes('[dry-run]'));
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('sleep real: dedup elimina duplicado', async () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    const db = openDb(params);
    const ts = '2026-01-01T00:00:00.000Z';
    db.prepare('INSERT INTO lessons (ts,kind,text,floor,weight,embedding) VALUES (?,?,?,?,?,?)')
      .run(ts, 'pattern', 'leccion A', 0.1, 1.0, toBlob(makeVec(1.0)));
    db.prepare('INSERT INTO lessons (ts,kind,text,floor,weight,embedding) VALUES (?,?,?,?,?,?)')
      .run(ts, 'pattern', 'leccion B dup', 0.1, 1.5, toBlob(makeVec(1.0, 0.001)));

    const result = await sleep(root, params, db, { dryRun: false });
    const count = db.prepare('SELECT COUNT(*) n FROM lessons').get().n;
    assert.equal(count, 1);
    assert.ok(result.json.steps.dedup.merges >= 1);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});
