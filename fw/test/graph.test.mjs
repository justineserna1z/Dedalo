import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseDecisions,
  parseIncidents,
  isColdStart,
  buildGraphModel,
  graphRender,
  renderMapHtml,
  forceLayout,
} from '../lib/graph.mjs';
import { openDb } from '../lib/db.mjs';
import { makeTmpRoot, cleanupRoot, makeTestParams } from '../test-utils/helpers.mjs';

const FIXTURE_DIR = dirname(fileURLToPath(import.meta.url));
const FAKE_SERVER = join(FIXTURE_DIR, '..', 'fixtures', 'fake-mcp-server.mjs');

function seedKnowledgeOnly(root) {
  mkdirSync(join(root, 'docs'), { recursive: true });
  writeFileSync(join(root, 'docs', 'DECISIONS_LOG.md'), [
    '# Log',
    '### [ARCH-01] Primera decisión',
    '**Fecha:** 2026-07-01 · **Estado:** CERRADA · **Área:** ARCH',
    '',
    '### [DATA-02] Segunda',
    '**Fecha:** 2026-07-02 · **Estado:** CERRADA · **Área:** DATA',
  ].join('\n'), 'utf8');
  writeFileSync(join(root, 'docs', 'INCIDENT_LOG.md'), [
    '# Incidentes',
    '## 2026-07-03 — Timeout en deploy',
    '**Síntoma:** El servicio no respondía.',
    '**Causa raíz:** Falta de healthcheck.',
    '**Regla preventiva:** Siempre definir healthcheck antes de deploy.',
  ].join('\n'), 'utf8');
}

function writeFakeMcp(root) {
  writeFileSync(join(root, '.mcp.json'), JSON.stringify({
    mcpServers: {
      'codebase-memory-mcp': {
        command: process.execPath,
        args: [FAKE_SERVER],
      },
    },
  }, null, 2), 'utf8');
}


test('parseDecisions y parseIncidents: entradas de ejemplo', () => {
  const root = makeTmpRoot();
  try {
    seedKnowledgeOnly(root);
    const decisions = parseDecisions(root);
    assert.equal(decisions.length, 2);
    assert.equal(decisions[0].id, 'ARCH-01');
    assert.equal(decisions[0].estado, 'CERRADA');

    const incidents = parseIncidents(root);
    assert.equal(incidents.length, 1);
    assert.match(incidents[0].sintoma, /no respondía/);
    assert.match(incidents[0].regla, /healthcheck/);
  } finally {
    cleanupRoot(root);
  }
});

test('isColdStart: proyecto sin historia', () => {
  assert.equal(isColdStart([], [], []), true);
  assert.equal(isColdStart([{ estado: 'CERRADA' }], [], []), false);
});

test('graphRender: degradación sin .mcp.json muestra nota', async () => {
  const root = makeTmpRoot();
  try {
    seedKnowledgeOnly(root);
    const params = makeTestParams(root);
    const result = await graphRender(root, params, { deps: { openMapHtml: async () => {} } });
    assert.equal(result.exitCode, 2);
    assert.equal(result.json.degraded, true);
    assert.ok(existsSync(result.json.path));
    const html = readFileSync(result.json.path, 'utf8');
    assert.match(html, /Sin nodos de código/);
    assert.match(html, /ARCH-01/);
  } finally {
    cleanupRoot(root);
  }
});

test('graphRender: cold-start con mensaje y EJEMPLO', async () => {
  const root = makeTmpRoot();
  try {
    mkdirSync(join(root, 'docs'), { recursive: true });
    writeFileSync(join(root, 'docs', 'DECISIONS_LOG.md'), '# plantilla\n', 'utf8');
    const params = makeTestParams(root);
    const result = await graphRender(root, params, { deps: { openMapHtml: async () => {} } });
    assert.equal(result.json.coldStart, true);
    const html = readFileSync(result.json.path, 'utf8');
    assert.match(html, /no tiene historia todavía/);
    assert.match(html, /EJEMPLO/);
  } finally {
    cleanupRoot(root);
  }
});

test('graphRender: nodos de código vía fake-mcp-server', async () => {
  const root = makeTmpRoot();
  try {
    seedKnowledgeOnly(root);
    writeFakeMcp(root);
    const params = makeTestParams(root);
    const result = await graphRender(root, params, { deps: { openMapHtml: async () => {} } });
    assert.equal(result.json.degraded, false);
    assert.ok(result.json.nodes.codigo >= 2);
    const html = readFileSync(result.json.path, 'utf8');
    assert.match(html, /lib\/db\.mjs/);
  } finally {
    cleanupRoot(root);
  }
});

test('HTML autocontenido: sin URLs http fuera de datos embebidos', async () => {
  const root = makeTmpRoot();
  try {
    seedKnowledgeOnly(root);
    const params = makeTestParams(root);
    const db = openDb(params);
    db.prepare(
      "INSERT INTO lessons (ts, kind, text, source, floor, weight) VALUES (datetime('now'), 'constraint', 'Ver SPEC en docs/SPEC_CLI_CONTRACT.md', 'test', 0.45, 1)",
    ).run();
    db.close();

    const result = await graphRender(root, params, { deps: { openMapHtml: async () => {} } });
    const html = readFileSync(result.json.path, 'utf8');
    const withoutData = html.replace(/<script>[\s\S]*?<\/script>/, '');
    assert.doesNotMatch(withoutData, /https?:\/\//);
  } finally {
    cleanupRoot(root);
  }
});

test('buildGraphModel: arista APLICA_A cuando lección menciona archivo', () => {
  const model = buildGraphModel({
    project: 'test',
    date: '2026-07-07',
    codeFiles: ['lib/db.mjs'],
    codeDegraded: false,
    codeDegradeReason: null,
    decisions: [],
    incidents: [],
    lessons: [{ id: 1, kind: 'constraint', text: 'No tocar lib/db.mjs sin spec', source: 'x', floor: 0.45, weight: 1 }],
    tasks: [],
    coldStart: false,
    params: { graph: { force_iterations: 10 } },
  });
  assert.ok(model.edges.some((e) => e.kind === 'APLICA_A'));
  const layout = forceLayout(model.nodes, model.edges, 10);
  const html = renderMapHtml(model, layout);
  assert.match(html, /Las reglas que no puedes romper/);
});
