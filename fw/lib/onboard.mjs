// fw/lib/onboard.mjs — ceremonia de onboarding y modo --verify.
// Spec: docs/SPEC_ONBOARDING.md, docs/SPEC_CLI_CONTRACT.md §4
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readFileSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { FW_ROOT, readConfig, writeConfig, openDb, loadParams } from './db.mjs';
import { doctor } from './doctor.mjs';
import { gpuDetect } from './gpu.mjs';
import { getExportDir, rebuildFromExport } from './export.mjs';
import { graphRender } from './graph.mjs';

const execFileP = promisify(execFile);

export const STEP_NAMES = ['preflight', 'instalacion', 'calibracion', 'memoria', 'telemetria', 'mapa'];
export const TELEMETRY_VALUES = ['off', 'local-only', 'aggregate'];

const DECISION_RE = /^###\s+\[[A-Z]+-\d+\]/m;

export function getInitScriptPath() {
  return join(FW_ROOT, '..', 'scripts', 'init-project.ps1');
}

export function needsInstall(root) {
  return !existsSync(join(root, '.framework'))
    || !existsSync(join(root, 'docs', 'DECISIONS_LOG.md'));
}

export function hasExportWithData(root, params) {
  const lessonsPath = join(getExportDir(root, params), 'lessons.jsonl');
  if (!existsSync(lessonsPath)) return false;
  const raw = readFileSync(lessonsPath, 'utf8').trim();
  return raw.length > 0;
}

export function countDecisionEntries(root) {
  const logPath = join(root, 'docs', 'DECISIONS_LOG.md');
  if (!existsSync(logPath)) return 0;
  const content = readFileSync(logPath, 'utf8');
  const matches = content.match(/^###\s+\[[A-Z]+-\d+\]/gm);
  return matches?.length ?? 0;
}

export function countLessonsByKind(db) {
  const rows = db.prepare('SELECT kind, COUNT(*) AS n FROM lessons GROUP BY kind').all();
  const counts = { constraint: 0, incident: 0, pattern: 0, preference: 0 };
  let total = 0;
  for (const r of rows) {
    counts[r.kind] = r.n;
    total += r.n;
  }
  return { total, ...counts };
}

export async function getGitUserEmail({ execGit = defaultExecGit } = {}) {
  try {
    const { stdout } = await execGit(['config', 'user.email']);
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

export async function gitEmailMatchesAuthors(root, email, { execGit = defaultExecGit } = {}) {
  if (!email) return false;
  try {
    const { stdout } = await execGit(['log', '--format=%ae', '-n', '50'], { cwd: root });
    const authors = new Set(stdout.split('\n').map((l) => l.trim().toLowerCase()).filter(Boolean));
    return authors.has(email.toLowerCase());
  } catch {
    return false;
  }
}

export async function detectScenario(root, params, { hadConfigBefore, deps = {} } = {}) {
  const execGit = deps.execGit ?? defaultExecGit;
  const email = await getGitUserEmail({ execGit });
  if (await gitEmailMatchesAuthors(root, email, { execGit })) return 'C';
  if (hasExportWithData(root, params) && !hadConfigBefore) return 'A';
  return 'B';
}

async function defaultExecGit(args, opts = {}) {
  return execFileP('git', args, { ...opts, windowsHide: true });
}

async function defaultExecInit(root) {
  const script = getInitScriptPath();
  const { stdout, stderr } = await execFileP('powershell', [
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script,
    '-ProjectPath', resolve(root),
  ], { windowsHide: true });
  return (stdout + stderr).trim();
}

export function promptTelemetryInteractive(timeoutMs, { createRl = defaultCreateRl } = {}) {
  return new Promise((resolvePromise, reject) => {
    const rl = createRl();
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      rl.close();
      reject(new Error('timeout'));
    }, timeoutMs);

    rl.question(
      '¿Compartir telemetría para mejorar Dédalo? [off/local-only/aggregate] (default: off): ',
      (answer) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        rl.close();
        const trimmed = (answer ?? '').trim().toLowerCase();
        if (!trimmed) resolvePromise('off');
        else if (TELEMETRY_VALUES.includes(trimmed)) resolvePromise(trimmed);
        else resolvePromise('off');
      },
    );
  });
}

function defaultCreateRl() {
  return createInterface({ input: process.stdin, output: process.stdout });
}

export function formatMemorySummary(counts, tasks = 0) {
  const parts = [];
  if (counts.constraint) parts.push(`${counts.constraint} constraints`);
  if (counts.incident) parts.push(`${counts.incident} incidents`);
  if (counts.pattern) parts.push(`${counts.pattern} patterns`);
  if (counts.preference) parts.push(`${counts.preference} preferences`);
  const breakdown = parts.length ? ` (${parts.join(', ')})` : '';
  let msg = `${counts.total} lecciones recuperadas${breakdown}`;
  if (tasks > 0) msg += `\n  ${tasks} tareas de telemetría histórica`;
  return msg;
}

function formatClosingA(root, db) {
  const project = basename(resolve(root));
  const decisions = countDecisionEntries(root);
  const counts = countLessonsByKind(db);
  const lines = [
    '═══════════════════════════════════════════════════',
    `  CHECKLIST DE DÍA 1 — ${project}`,
    '═══════════════════════════════════════════════════',
    `  [ ] Leer docs/DECISIONS_LOG.md (${decisions} decisiones CERRADAS, son vinculantes)`,
    '  [ ] Leer el flujo de 7 etapas (skill `flow`)',
    '  [ ] Leer la sección "NO TOCAR" de CLAUDE.md',
    '  [ ] Tu rol: Ejecutor — recibes specs, no decides el plan',
    '  [ ] Producción: SIN acceso. Pide a Justin `fw prod-unlock` si lo necesitas.',
    '',
    '  Ícaro está disponible localmente y gratis: fw icaro "tu pregunta"',
    '  (propone, no decide — ver docs/SPEC_MASCOT.md)',
    '═══════════════════════════════════════════════════',
  ];
  if (counts.constraint > 0) {
    lines.splice(5, 0, `  [ ] Revisar ${counts.constraint} constraints en memoria`);
  }
  return lines.join('\n');
}

function formatClosingB(root) {
  const project = basename(resolve(root));
  return [
    '═══════════════════════════════════════════════════',
    `  CÓMO ARRANCAR — ${project}`,
    '═══════════════════════════════════════════════════',
    '  Este proyecto no tiene historia todavía — tu primera',
    '  decisión real va a aparecer en el mapa cuando exista.',
    '',
    '  [ ] Escribir tu primer spec en docs/specs/',
    '  [ ] Registrar tu primera decisión en docs/DECISIONS_LOG.md',
    '  [ ] Cuando ocurra un incidente, documentarlo en docs/INCIDENT_LOG.md',
    '  [ ] Leer el flujo de 7 etapas (skill `flow`)',
    '═══════════════════════════════════════════════════',
  ].join('\n');
}

function formatClosingC(root) {
  // No repetir el detalle de GPU aquí: el paso 3 (Calibración) ya lo
  // imprimió en este mismo run — bug real encontrado en la sesión 1 de
  // validación cruzada (Engram, 2026-07-07): salía duplicado.
  const project = basename(resolve(root));
  const lines = [
    `Bienvenido de vuelta a ${project}.`,
    'Sin mapa nuevo (corre `fw graph-render` cuando exista para uno actualizado).',
  ];
  return lines.join('\n');
}


function formatSummary(steps, project) {
  const total = steps.length;
  const complete = steps.filter((s) => s.status === 'ok' || s.status === 'skip').length;
  const degraded = steps.filter((s) => s.status === 'warn');
  if (degraded.length === 0) {
    return `✓ ${complete}/${total} pasos completos — Dédalo listo en ${project}.`;
  }
  const missing = degraded.map((s) => s.detail || s.name).join(', ');
  return `⚠ ${complete}/${total} pasos completos — faltan: ${missing}`;
}

function exitCodeFromSteps(steps, hadFatal = false) {
  if (hadFatal) return 3;
  if (steps.some((s) => s.status === 'warn')) return 2;
  return 0;
}

export async function onboard(root, params, options = {}) {
  const {
    telemetryFlag,
    jsonMode = false,
    deps = {},
  } = options;

  const project = basename(resolve(root));
  const steps = [];
  const humanLines = [];
  let hadFatal = false;

  const doctorFn = deps.doctor ?? ((r, p) => doctor(r, p, deps.doctorDeps ?? {}));
  const gpuDetectFn = deps.gpuDetect ?? gpuDetect;
  const runInitFn = deps.runInit ?? defaultExecInit;
  const promptTelemetryFn = deps.promptTelemetry ?? promptTelemetryInteractive;

  const hadConfigBefore = existsSync(join(root, '.framework', 'config.json'));
  const scenario = await detectScenario(root, params, { hadConfigBefore, deps });

  // 1. Preflight
  const preflight = await doctorFn(root, params);
  if (preflight.exitCode === 3) {
    steps.push({ name: 'preflight', status: 'fatal', detail: 'chequeos fatales' });
    return {
      exitCode: 3,
      human: preflight.human,
      json: { scenario, steps, summary: 'preflight fatal', preflight: preflight.json },
    };
  }
  const preflightStatus = preflight.exitCode === 2 ? 'warn' : 'ok';
  steps.push({ name: 'preflight', status: preflightStatus, detail: preflight.human.split('\n')[0] });
  humanLines.push(preflight.human);
  humanLines.push('');

  // 2. Instalación
  if (needsInstall(root)) {
    humanLines.push('No se encontró instalación previa — corriendo init-project.ps1...');
    try {
      const output = await runInitFn(root);
      if (output) humanLines.push(output);
      humanLines.push(`Dédalo instalado en ${project}.`);
      steps.push({ name: 'instalacion', status: 'ok', detail: 'init-project.ps1 ejecutado' });
    } catch (err) {
      steps.push({ name: 'instalacion', status: 'warn', detail: `init-project.ps1: ${err.message}` });
      humanLines.push(`⚠ init-project.ps1 falló: ${err.message}`);
    }
  } else {
    steps.push({ name: 'instalacion', status: 'skip', detail: 'ya instalado' });
  }
  humanLines.push('');

  // Recargar params tras posible instalación (data_dir persistido)
  params = deps.reloadParams ? deps.reloadParams(root) : loadParams(root);

  // 3. Calibración GPU
  humanLines.push('Calibrando GPU local...');
  const gpu = await gpuDetectFn(root, params);
  const gpuStatus = gpu.exitCode === 2 ? 'warn' : 'ok';
  steps.push({ name: 'calibracion', status: gpuStatus, detail: gpu.json?.choice ?? gpu.human });
  humanLines.push(gpu.human);
  humanLines.push('');

  // 4. Memoria
  const exportDir = getExportDir(root, params);
  const lessonsPath = join(exportDir, 'lessons.jsonl');
  let db = (deps.openDb ?? openDb)(params);
  try {
    const existing = db.prepare('SELECT COUNT(*) AS n FROM lessons').get().n;
    if (existsSync(lessonsPath) && hasExportWithData(root, params)) {
      if (existing === 0) {
        humanLines.push('Restaurando memoria institucional desde docs/export/...');
        const rebuilt = rebuildFromExport(exportDir, params, { force: false });
        if (rebuilt.exitCode === 3) {
          steps.push({ name: 'memoria', status: 'warn', detail: rebuilt.human });
          humanLines.push(`  ⚠ ${rebuilt.human}`);
        } else {
          db.close();
          db = (deps.openDb ?? openDb)(params);
          const counts = countLessonsByKind(db);
          const summary = formatMemorySummary(counts, rebuilt.tasks);
          steps.push({ name: 'memoria', status: 'ok', detail: summary.replace('\n', ' ') });
          humanLines.push(`  ${summary}`);
          humanLines.push('  Reconstruido — sin esperar, ya está disponible.');
          if (counts.total > 0) {
            humanLines.push('  (correr `fw embed-pending` cuando Ollama esté arriba para embeddings)');
          }
        }
      } else {
        const counts = countLessonsByKind(db);
        const msg = `memoria ya presente (${counts.total} lecciones)`;
        steps.push({ name: 'memoria', status: 'ok', detail: msg });
        humanLines.push(msg);
      }
    } else {
      steps.push({ name: 'memoria', status: 'skip', detail: 'nada que restaurar' });
    }
  } finally {
    if (db) db.close();
  }
  humanLines.push('');

  // 5. Telemetría
  let telemetryNote = null;
  const cfg = readConfig(root);
  let telemetryValue = cfg.telemetry_sharing ?? null;

  if (telemetryFlag && TELEMETRY_VALUES.includes(telemetryFlag)) {
    telemetryValue = telemetryFlag;
    cfg.telemetry_sharing = telemetryValue;
    cfg.telemetry_sharing_set_at = new Date().toISOString();
    writeConfig(root, cfg);
    steps.push({ name: 'telemetria', status: 'ok', detail: `telemetry_sharing = ${telemetryValue}` });
  } else if (telemetryValue) {
    steps.push({ name: 'telemetria', status: 'skip', detail: `telemetry_sharing = ${telemetryValue} (heredado)` });
  } else if (scenario === 'C') {
    telemetryValue = 'off';
    cfg.telemetry_sharing = telemetryValue;
    cfg.telemetry_sharing_set_at = new Date().toISOString();
    writeConfig(root, cfg);
    steps.push({ name: 'telemetria', status: 'skip', detail: 'off (escenario C, sin prompt)' });
  } else if (jsonMode) {
    telemetryValue = 'off';
    cfg.telemetry_sharing = telemetryValue;
    cfg.telemetry_sharing_set_at = new Date().toISOString();
    writeConfig(root, cfg);
    telemetryNote = 'telemetry_sharing = off (default en --json sin --telemetry)';
    steps.push({ name: 'telemetria', status: 'ok', detail: telemetryNote });
  } else {
    try {
      const timeout = params.onboard?.readline_timeout_ms ?? 120_000;
      telemetryValue = await promptTelemetryFn(timeout);
      cfg.telemetry_sharing = telemetryValue;
      cfg.telemetry_sharing_set_at = new Date().toISOString();
      writeConfig(root, cfg);
      humanLines.push(`telemetry_sharing = ${telemetryValue}`);
      steps.push({ name: 'telemetria', status: 'ok', detail: `telemetry_sharing = ${telemetryValue}` });
    } catch {
      telemetryValue = 'off';
      cfg.telemetry_sharing = telemetryValue;
      cfg.telemetry_sharing_set_at = new Date().toISOString();
      writeConfig(root, cfg);
      steps.push({ name: 'telemetria', status: 'warn', detail: 'timeout — default off' });
    }
  }
  if (telemetryNote) humanLines.push(telemetryNote);
  humanLines.push('');

  // 6. Mapa
  if (scenario !== 'C') {
    humanLines.push('Generando el mapa del proyecto...');
    try {
      const mapResult = await (deps.graphRender ?? graphRender)(root, params, {
        open: !jsonMode,
        jsonMode,
      });
      steps.push({
        name: 'mapa',
        status: 'ok',
        detail: mapResult.json.path,
      });
      humanLines.push(`  → ${mapResult.json.path}${!jsonMode ? ' generado' : ''}`);
      if (mapResult.json.degraded) {
        humanLines.push('  (mapa parcial — sin nodos de código MCP)');
      }
    } catch (err) {
      steps.push({ name: 'mapa', status: 'warn', detail: err.message });
      humanLines.push(`  ⚠ mapa no generado: ${err.message}`);
    }
  } else {
    steps.push({ name: 'mapa', status: 'skip', detail: 'escenario C — sin mapa nuevo' });
  }
  humanLines.push('');

  // 7. Cierre según escenario
  db = (deps.openDb ?? openDb)(params);
  let closing = '';
  try {
    if (scenario === 'A') {
      closing = formatClosingA(root, db);
      humanLines.push(closing);
    } else if (scenario === 'B') {
      closing = formatClosingB(root);
      humanLines.push(closing);
    } else if (scenario === 'C') {
      closing = formatClosingC(root);
      humanLines.push(closing);
    }
  } finally {
    db.close();
  }
  humanLines.push('');

  // 8. Resumen final
  const summary = formatSummary(steps, project);
  humanLines.push(summary);

  return {
    exitCode: exitCodeFromSteps(steps, hadFatal),
    human: humanLines.join('\n'),
    json: { scenario, steps, summary, telemetry_sharing: telemetryValue },
  };
}

export function onboardVerify(root, params, deps = {}) {
  const issues = [];
  const cfgPath = join(root, '.framework', 'config.json');

  if (!existsSync(cfgPath)) {
    issues.push('falta .framework/config.json');
  } else {
    const cfg = readConfig(root);
    if (!cfg.local_model && !cfg.gpu_detected_at) {
      issues.push('GPU no calibrada en config.json');
    }
    if (!cfg.telemetry_sharing) {
      issues.push('telemetry_sharing no configurado');
    }
  }

  try {
    const db = (deps.openDb ?? openDb)(params);
    try {
      db.prepare('SELECT COUNT(*) AS n FROM lessons').get();
    } finally {
      db.close();
    }
  } catch (err) {
    issues.push(`fw.db inaccesible: ${err.message}`);
  }

  const steps = [
    { name: 'config', status: issues.some((i) => i.includes('config')) ? 'warn' : 'ok', detail: existsSync(cfgPath) ? 'presente' : 'ausente' },
    { name: 'gpu', status: issues.some((i) => i.includes('GPU')) ? 'warn' : 'ok', detail: readConfig(root).local_model ?? 'sin calibrar' },
    { name: 'db', status: issues.some((i) => i.includes('fw.db')) ? 'warn' : 'ok', detail: params.dataDir },
    { name: 'telemetria', status: issues.some((i) => i.includes('telemetry')) ? 'warn' : 'ok', detail: readConfig(root).telemetry_sharing ?? 'sin definir' },
  ];

  const exitCode = issues.length > 0 ? 2 : 0;
  const summary = exitCode === 0
    ? '✓ verificación OK — onboard completo'
    : `⚠ verificación incompleta — ${issues.join('; ')}`;

  return {
    exitCode,
    human: issues.length > 0
      ? `Verificación onboard:\n${issues.map((i) => `  ✗ ${i}`).join('\n')}\n${summary}`
      : `Verificación onboard:\n  ✓ config.json con GPU detectada\n  ✓ fw.db accesible\n  ✓ telemetry_sharing configurado\n${summary}`,
    json: { scenario: null, steps, summary, issues },
  };
}
