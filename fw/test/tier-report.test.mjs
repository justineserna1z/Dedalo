import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { openDb } from '../lib/db.mjs';
import { analyzeGroups, tierReport } from '../lib/tier-report.mjs';
import { makeTmpRoot, cleanupRoot, makeTestParams } from '../test-utils/helpers.mjs';

const PARAMS = {
  evidence: {
    min_cases_param_change: 10,
    approval_underprovisioned: 0.60,
    approval_overprovisioned_delta: 0.02,
  },
};

function seedTasks(db, rows) {
  const stmt = db.prepare(`INSERT INTO tasks (ts,tipo,modelo,resultado,dur_min,costo_usd,costo_estimado)
    VALUES (?,?,?,?,?,?,?)`);
  for (const r of rows) {
    stmt.run('2026-01-01', r.tipo, r.modelo, r.resultado, r.dur ?? 10, r.costo ?? null, r.est ?? 0);
  }
}

test('tier-report n<10: sin sugerencias, mensaje de evidencia insuficiente', () => {
  const rows = Array.from({ length: 5 }, () => ({
    tipo: 'feature', modelo: 'cursor-agent', resultado: 'aprobado',
  }));
  const { groups, suggestions } = analyzeGroups(rows, PARAMS);
  assert.equal(groups[0].sufficient_evidence, false);
  assert.equal(suggestions.length, 0);
});

test('tier-report: sub-aprovisionado dispara sugerencia subir (n>=10, aprob<60%)', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({
    tipo: 'bugfix', modelo: 'claude-haiku-4-5',
    resultado: i < 5 ? 'aprobado' : 'rechazado',
  }));
  const { suggestions } = analyzeGroups(rows, PARAMS);
  assert.ok(suggestions.some((s) => s.type === 'subir'));
});

test('tier-report: sobre-aprovisionado dispara sugerencia bajar', () => {
  const cheap = Array.from({ length: 12 }, () => ({
    tipo: 'refactor', modelo: 'claude-haiku-4-5', resultado: 'aprobado',
  }));
  const expensive = Array.from({ length: 12 }, () => ({
    tipo: 'refactor', modelo: 'claude-sonnet-5', resultado: 'aprobado',
  }));
  const { suggestions } = analyzeGroups([...cheap, ...expensive], PARAMS);
  assert.ok(suggestions.some((s) => s.type === 'bajar'));
});

test('tierReport integrado: n<10 muestra sin evidencia suficiente', () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    const db = openDb(params);
    seedTasks(db, Array.from({ length: 5 }, () => ({
      tipo: 'test', modelo: 'cursor-agent', resultado: 'aprobado',
    })));
    const result = tierReport(db, PARAMS);
    assert.match(result.human, /sin evidencia suficiente/);
    assert.equal(result.json.suggestions.length, 0);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('tierReport: nunca sugiere con n<10 aunque tasas sean malas', () => {
  const rows = Array.from({ length: 5 }, () => ({
    tipo: 'critica', modelo: 'cursor-agent', resultado: 'rechazado',
  }));
  const { suggestions } = analyzeGroups(rows, PARAMS);
  assert.equal(suggestions.length, 0);
});
