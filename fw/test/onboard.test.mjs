import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import {
  detectScenario,
  needsInstall,
  hasExportWithData,
  countDecisionEntries,
  onboard,
  onboardVerify,
  TELEMETRY_VALUES,
} from '../lib/onboard.mjs';
import { writeConfig, openDb } from '../lib/db.mjs';
import { getExportDir } from '../lib/export.mjs';
import { makeTmpRoot, cleanupRoot, makeTestParams } from '../test-utils/helpers.mjs';

const okDoctor = {
  exitCode: 0,
  human: '✓ preflight OK (6/6)',
  json: { ok: true, checks: [] },
};

const okGpu = {
  exitCode: 0,
  human: 'GPU: 6.0 GB VRAM (nvidia-smi)\nElegido: gemma4:e2b',
  json: { choice: 'gemma4:e2b', vram_gb: 6.0 },
};

function stubDeps(overrides = {}) {
  return {
    doctor: () => Promise.resolve(okDoctor),
    gpuDetect: () => Promise.resolve(okGpu),
    runInit: async () => '  + docs/DECISIONS_LOG.md\n  + .framework/',
    promptTelemetry: () => Promise.reject(new Error('no debería preguntar')),
    openDb: (params) => openDb(params),
    graphRender: async (root) => ({
      exitCode: 0,
      human: `Mapa generado: ${join(root, 'docs', '.framework', 'mapa-test.html')}`,
      json: {
        path: join(root, 'docs', '.framework', 'mapa-test.html'),
        nodes: { codigo: 0, decisiones: 0, incidentes: 0, lecciones: 0 },
        edges: 0,
        degraded: true,
        coldStart: true,
      },
    }),
    ...overrides,
  };
}

function seedExport(root, params, lessons = 2) {
  const exportDir = getExportDir(root, params);
  mkdirSync(exportDir, { recursive: true });
  const lines = [];
  for (let i = 1; i <= lessons; i++) {
    lines.push(JSON.stringify({
      id: i, ts: new Date().toISOString(), kind: 'constraint',
      text: `lección ${i}`, source: 'test', floor: 0.45, weight: 1, last_used: null,
    }));
  }
  writeFileSync(join(exportDir, 'lessons.jsonl'), lines.join('\n') + '\n', 'utf8');
}

test('needsInstall: true sin .framework ni DECISIONS_LOG', () => {
  const root = makeTmpRoot();
  try {
    assert.equal(needsInstall(root), true);
  } finally {
    cleanupRoot(root);
  }
});

test('needsInstall: false con ambos presentes', () => {
  const root = makeTmpRoot();
  try {
    mkdirSync(join(root, '.framework'), { recursive: true });
    mkdirSync(join(root, 'docs'), { recursive: true });
    writeFileSync(join(root, 'docs', 'DECISIONS_LOG.md'), '# log\n', 'utf8');
    assert.equal(needsInstall(root), false);
  } finally {
    cleanupRoot(root);
  }
});

test('detectScenario B: proyecto sin historia', async () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    const scenario = await detectScenario(root, params, { hadConfigBefore: false });
    assert.equal(scenario, 'B');
  } finally {
    cleanupRoot(root);
  }
});

test('detectScenario A: export con datos y sin config previa', async () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    seedExport(root, params, 3);
    const scenario = await detectScenario(root, params, { hadConfigBefore: false });
    assert.equal(scenario, 'A');
  } finally {
    cleanupRoot(root);
  }
});

test('detectScenario C: email coincide con autores (inyectado)', async () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    seedExport(root, params, 1);
    const execGit = async (args, opts = {}) => {
      if (args[0] === 'config') return { stdout: 'dev@example.com\n' };
      if (args[0] === 'log') return { stdout: 'dev@example.com\nother@x.com\n' };
      return { stdout: '' };
    };
    const scenario = await detectScenario(root, params, {
      hadConfigBefore: false,
      deps: { execGit },
    });
    assert.equal(scenario, 'C');
  } finally {
    cleanupRoot(root);
  }
});

test('hasExportWithData: false sin archivo', () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    assert.equal(hasExportWithData(root, params), false);
  } finally {
    cleanupRoot(root);
  }
});

test('countDecisionEntries: cuenta entradas [AREA-NN]', () => {
  const root = makeTmpRoot();
  try {
    mkdirSync(join(root, 'docs'), { recursive: true });
    writeFileSync(join(root, 'docs', 'DECISIONS_LOG.md'), [
      '# Log',
      '### [ARCH-01] Primera',
      '### [DATA-02] Segunda',
    ].join('\n'), 'utf8');
    assert.equal(countDecisionEntries(root), 2);
  } finally {
    cleanupRoot(root);
  }
});

test('onboard escenario B: --telemetry evita prompt interactivo', async () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    let prompted = false;
    const result = await onboard(root, params, {
      telemetryFlag: 'local-only',
      jsonMode: true,
      deps: stubDeps({
        promptTelemetry: () => { prompted = true; return Promise.resolve('off'); },
        reloadParams: () => makeTestParams(root),
      }),
    });
    assert.equal(prompted, false);
    assert.equal(result.exitCode, 0);
    assert.equal(result.json.scenario, 'B');
    assert.equal(result.json.telemetry_sharing, 'local-only');
    const telem = result.json.steps.find((s) => s.name === 'telemetria');
    assert.equal(telem.status, 'ok');
    assert.match(result.human, /CÓMO ARRANCAR/);
  } finally {
    cleanupRoot(root);
  }
});

test('onboard escenario B: init-project inyectado, no powershell real', async () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    let initCalled = false;
    const result = await onboard(root, params, {
      telemetryFlag: 'off',
      jsonMode: true,
      deps: stubDeps({
        runInit: async (r) => {
          initCalled = true;
          mkdirSync(join(r, '.framework'), { recursive: true });
          mkdirSync(join(r, 'docs'), { recursive: true });
          writeFileSync(join(r, 'docs', 'DECISIONS_LOG.md'), '# plantilla\n', 'utf8');
          return '  + docs/DECISIONS_LOG.md';
        },
        reloadParams: () => makeTestParams(root),
      }),
    });
    assert.equal(initCalled, true);
    const inst = result.json.steps.find((s) => s.name === 'instalacion');
    assert.equal(inst.status, 'ok');
  } finally {
    cleanupRoot(root);
  }
});

test('onboard escenario A: rebuild desde export con DB vacía', async () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    seedExport(root, params, 2);
    mkdirSync(join(root, '.framework'), { recursive: true });
    writeFileSync(join(root, 'docs', 'DECISIONS_LOG.md'), '### [ARCH-01] x\n', 'utf8');
    // loadParams persiste config.json — escenario A exige que no existiera antes
    const cfgPath = join(root, '.framework', 'config.json');
    if (existsSync(cfgPath)) unlinkSync(cfgPath);

    const result = await onboard(root, params, {
      telemetryFlag: 'off',
      jsonMode: true,
      deps: stubDeps({
        runInit: async () => '',
        reloadParams: () => makeTestParams(root),
      }),
    });
    assert.equal(result.json.scenario, 'A');
    const mem = result.json.steps.find((s) => s.name === 'memoria');
    assert.equal(mem.status, 'ok');
    assert.match(mem.detail, /2 lecciones recuperadas/);
    assert.match(result.human, /CHECKLIST DE DÍA 1/);

    const db = openDb(makeTestParams(root));
    const n = db.prepare('SELECT COUNT(*) AS c FROM lessons').get().c;
    db.close();
    assert.equal(n, 2);
  } finally {
    cleanupRoot(root);
  }
});

test('onboard --json sin --telemetry: default off sin prompt', async () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    let prompted = false;
    const result = await onboard(root, params, {
      jsonMode: true,
      deps: stubDeps({
        promptTelemetry: () => { prompted = true; return Promise.resolve('aggregate'); },
        reloadParams: () => makeTestParams(root),
      }),
    });
    assert.equal(prompted, false);
    assert.equal(result.json.telemetry_sharing, 'off');
  } finally {
    cleanupRoot(root);
  }
});

test('onboardVerify: proyecto recién onboardeado → exit 0', async () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    mkdirSync(join(root, '.framework'), { recursive: true });
    writeConfig(root, {
      local_model: 'gemma4:e2b',
      gpu_detected_at: new Date().toISOString(),
      telemetry_sharing: 'off',
    });
    openDb(params).close();

    const result = onboardVerify(root, params);
    assert.equal(result.exitCode, 0);
    assert.match(result.human, /verificación OK/);
    assert.equal(result.json.issues.length, 0);
  } finally {
    cleanupRoot(root);
  }
});

test('onboardVerify: falta telemetría → exit 2', () => {
  const root = makeTmpRoot();
  try {
    const params = makeTestParams(root);
    mkdirSync(join(root, '.framework'), { recursive: true });
    writeConfig(root, { local_model: 'gemma4:e2b', gpu_detected_at: new Date().toISOString() });
    openDb(params).close();

    const result = onboardVerify(root, params);
    assert.equal(result.exitCode, 2);
    assert.ok(result.json.issues.some((i) => i.includes('telemetry')));
  } finally {
    cleanupRoot(root);
  }
});

test('TELEMETRY_VALUES incluye los tres modos', () => {
  assert.deepEqual(TELEMETRY_VALUES, ['off', 'local-only', 'aggregate']);
});
