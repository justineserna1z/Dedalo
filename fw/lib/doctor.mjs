// fw/lib/doctor.mjs — preflight con degradación explícita.
// Spec: docs/SPEC_ONBOARDING.md §0, docs/SPEC_CLI_CONTRACT.md §4
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const execFileP = promisify(execFile);

export const NODE_DOWNLOAD_URL = 'https://nodejs.org/';

export function parseNodeVersion(version) {
  const m = String(version).match(/^v?(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return { major: 0, minor: 0, patch: 0 };
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3] ?? 0) };
}

export function nodeVersionOk(version) {
  const { major, minor } = parseNodeVersion(version);
  return major > 22 || (major === 22 && minor >= 5);
}

export async function checkNodeSqlite({ version = process.version, importSqlite = () => import('node:sqlite') } = {}) {
  if (!nodeVersionOk(version)) {
    return {
      name: 'node',
      status: 'fatal',
      detail: `Node ${version} — se requiere >= 22.5`,
      fix: `Instalar Node >= 22.5: ${NODE_DOWNLOAD_URL}`,
    };
  }
  try {
    await importSqlite();
    return { name: 'node', status: 'ok', detail: `Node ${version} con node:sqlite`, fix: null };
  } catch {
    return {
      name: 'node',
      status: 'fatal',
      detail: `Node ${version} sin soporte node:sqlite`,
      fix: `Instalar Node >= 22.5: ${NODE_DOWNLOAD_URL}`,
    };
  }
}

export async function checkGit(root, { execGit = defaultExecGit } = {}) {
  try {
    await execGit(['--version']);
  } catch {
    return {
      name: 'git',
      status: 'warn',
      detail: 'Git no encontrado en PATH',
      fix: 'Instalar Git: https://git-scm.com/download/win',
    };
  }
  try {
    await execGit(['rev-parse', '--git-dir'], { cwd: root });
    return { name: 'git', status: 'ok', detail: 'Repositorio git inicializado', fix: null };
  } catch {
    return {
      name: 'git',
      status: 'warn',
      detail: `No hay repositorio git en ${root}`,
      fix: `git init en ${root}`,
    };
  }
}

export async function checkOllamaReachable(ollamaUrl, timeoutMs, { fetchFn = fetch } = {}) {
  try {
    const r = await fetchFn(`${ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return { name: 'ollama', status: 'ok', detail: `Ollama responde en ${ollamaUrl}`, fix: null };
  } catch {
    return {
      name: 'ollama',
      status: 'warn',
      detail: `Ollama no responde en ${ollamaUrl}`,
      fix: 'ollama serve',
    };
  }
}

export function modelPresentInTags(tagsJson, model) {
  const names = (tagsJson?.models ?? []).map((m) => m.name ?? '');
  const base = model.split(':')[0];
  return names.some((n) => n === model || n.startsWith(`${base}:`) || n === base);
}

export async function checkEmbedModel(
  { ollamaUrl, model, reachTimeoutMs, pullTimeoutMs },
  { fetchFn = fetch } = {},
) {
  let tags;
  try {
    const r = await fetchFn(`${ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(reachTimeoutMs) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    tags = await r.json();
  } catch {
    return {
      name: 'embed_model',
      status: 'warn',
      detail: 'Ollama no disponible — no se pudo verificar el modelo de embeddings',
      fix: 'ollama serve',
    };
  }

  if (modelPresentInTags(tags, model)) {
    return { name: 'embed_model', status: 'ok', detail: `Modelo ${model} presente en Ollama`, fix: null };
  }

  try {
    const r = await fetchFn(`${ollamaUrl}/api/pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: model, stream: false }),
      signal: AbortSignal.timeout(pullTimeoutMs),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const body = await r.json();
    if (body?.error) throw new Error(body.error);
    return { name: 'embed_model', status: 'ok', detail: `Modelo ${model} descargado automáticamente`, fix: null };
  } catch {
    return {
      name: 'embed_model',
      status: 'warn',
      detail: `Modelo ${model} no encontrado en Ollama`,
      fix: `ollama pull ${model}`,
    };
  }
}

/**
 * AUDIT-01 F1.3 — Procedencia de los embeddings almacenados vs `params.embed`.
 *
 * Un cambio de `FW_EMBED_MODEL` / `FW_EMBED_DIMS` deja los vectores viejos
 * ilegibles: `lessons-search` los descarta y responde "(sin lecciones
 * relevantes)". Este check hace visible esa pérdida antes de que se confunda
 * con "no hay nada que recordar".
 *
 * Las dimensiones reales se leen del BLOB (`length(embedding)/4`), así que el
 * chequeo también funciona para lecciones anteriores a la migración.
 */
export async function checkEmbedDims(params, { openDbFn, existsFn = existsSync } = {}) {
  const dbPath = join(params.dataDir ?? '', 'fw.db');
  if (!params.dataDir || !existsFn(dbPath)) {
    return { name: 'embed_dims', status: 'ok', detail: 'sin fw.db todavía — nada que verificar', fix: null };
  }

  let groups;
  let db;
  try {
    const open = openDbFn ?? (await import('./db.mjs')).openDb;
    db = open(params);
    groups = db.prepare(`
      SELECT COALESCE(embed_model, '(desconocido)') AS model,
             length(embedding) / 4 AS dims,
             COUNT(*) AS n
      FROM lessons WHERE embedding IS NOT NULL
      GROUP BY model, dims
    `).all();
  } catch (err) {
    return { name: 'embed_dims', status: 'warn', detail: `no se pudo leer fw.db: ${err.message}`, fix: 'fw doctor tras verificar FW_DATA_DIR' };
  } finally {
    db?.close();
  }

  const { model, dims } = params.embed;
  if (groups.length === 0) {
    return { name: 'embed_dims', status: 'ok', detail: 'sin embeddings almacenados', fix: null };
  }

  // Modelo '(desconocido)' = lección anterior a la migración: solo se puede
  // comparar por dimensiones, y eso alcanza para saber si sigue siendo legible.
  const bad = groups.filter((g) => g.dims !== dims || (g.model !== '(desconocido)' && g.model !== model));
  if (bad.length === 0) {
    const total = groups.reduce((s, g) => s + g.n, 0);
    return { name: 'embed_dims', status: 'ok', detail: `${total} embedding(s) compatibles con ${model}/${dims}d`, fix: null };
  }

  const nBad = bad.reduce((s, g) => s + g.n, 0);
  const detalle = bad.map((g) => `${g.n}×${g.model}/${g.dims}d`).join(', ');
  return {
    name: 'embed_dims',
    status: 'warn',
    detail: `${nBad} embedding(s) incompatibles con ${model}/${dims}d (${detalle}) — quedan fuera de toda búsqueda`,
    fix: `restaurar embed.model=${bad[0].model}/embed.dims=${bad[0].dims}, o re-generar: UPDATE lessons SET embedding=NULL; fw embed-pending`,
  };
}

export async function checkPowerShellPolicy({ execPwsh = defaultExecPwsh } = {}) {
  try {
    const { stdout } = await execPwsh([
      '-NoProfile',
      '-Command',
      'Get-ExecutionPolicy -Scope CurrentUser',
    ]);
    const policy = stdout.trim();
    if (policy === 'Restricted' || policy === 'AllSigned') {
      return {
        name: 'powershell',
        status: 'warn',
        detail: `ExecutionPolicy CurrentUser: ${policy}`,
        fix: 'Set-ExecutionPolicy -Scope CurrentUser RemoteSigned',
      };
    }
    return { name: 'powershell', status: 'ok', detail: `ExecutionPolicy: ${policy}`, fix: null };
  } catch {
    return {
      name: 'powershell',
      status: 'warn',
      detail: 'No se pudo leer ExecutionPolicy de PowerShell',
      fix: 'Set-ExecutionPolicy -Scope CurrentUser RemoteSigned',
    };
  }
}

export async function checkGpuDetectable({ execGpu = defaultExecGpu } = {}) {
  try {
    await execGpu.nvidiaSmi();
    return { name: 'gpu', status: 'ok', detail: 'GPU detectable vía nvidia-smi', fix: null };
  } catch { /* continuar */ }

  try {
    await execGpu.wmi();
    return { name: 'gpu', status: 'ok', detail: 'GPU detectable vía WMI', fix: null };
  } catch { /* continuar */ }

  return {
    name: 'gpu',
    status: 'warn',
    detail: 'GPU no detectable (nvidia-smi ni WMI)',
    fix: 'fw gpu-detect usará la variante más pequeña de gemma4',
  };
}

async function defaultExecGit(args, opts = {}) {
  return execFileP('git', args, { ...opts, windowsHide: true });
}

async function defaultExecPwsh(args) {
  return execFileP('powershell', args, { windowsHide: true });
}

const defaultExecGpu = {
  nvidiaSmi: () => execFileP('nvidia-smi', ['--query-gpu=name', '--format=csv,noheader'], { windowsHide: true }),
  wmi: () => execFileP('powershell', ['-NoProfile', '-Command',
    '(Get-CimInstance Win32_VideoController | Where-Object { $_.AdapterRAM -gt 0 } | Select-Object -First 1).Name'],
    { windowsHide: true }),
};

function formatHuman(checks) {
  const okCount = checks.filter((c) => c.status === 'ok').length;
  if (okCount === checks.length) {
    return `✓ preflight OK (${okCount}/${checks.length})`;
  }
  const labels = {
    node: 'Node >= 22.5 + node:sqlite',
    git: 'Git + repo inicializado',
    ollama: 'Ollama alcanzable',
    embed_model: 'Modelo de embeddings',
    embed_dims: 'Embeddings almacenados compatibles',
    powershell: 'PowerShell scripts',
    gpu: 'GPU detectable',
  };
  const lines = checks.map((c) => {
    const mark = c.status === 'ok' ? '✓' : '✗';
    const label = labels[c.name] ?? c.name;
    const fix = c.fix ? `\n    → ${c.fix}` : '';
    return `  ${mark} ${label}: ${c.detail}${fix}`;
  });
  return `Preflight Dédalo (${okCount}/${checks.length} OK):\n${lines.join('\n')}`;
}

function exitCodeFromChecks(checks) {
  if (checks.some((c) => c.status === 'fatal')) return 3;
  if (checks.some((c) => c.status === 'warn')) return 2;
  return 0;
}

export async function doctor(root, params, deps = {}) {
  const {
    checkNode = () => checkNodeSqlite(deps.node ?? {}),
    checkGitFn = () => checkGit(root, deps.git ?? {}),
    checkOllamaFn = () => checkOllamaReachable(
      params.embed.ollama_url,
      params.doctor.ollama_timeout_ms,
      deps.ollama ?? {},
    ),
    checkEmbedFn = () => checkEmbedModel({
      ollamaUrl: params.embed.ollama_url,
      model: params.embed.model,
      reachTimeoutMs: params.doctor.ollama_timeout_ms,
      pullTimeoutMs: params.doctor.pull_timeout_ms,
    }, deps.embed ?? {}),
    checkEmbedDimsFn = () => checkEmbedDims(params, deps.embed_dims ?? {}),
    checkPwshFn = () => checkPowerShellPolicy(deps.powershell ?? {}),
    checkGpuFn = () => checkGpuDetectable(deps.gpu ?? {}),
  } = deps;

  const checks = [
    await checkNode(),
    await checkGitFn(),
    await checkOllamaFn(),
    await checkEmbedFn(),
    await checkEmbedDimsFn(),
    await checkPwshFn(),
    await checkGpuFn(),
  ];

  const exitCode = exitCodeFromChecks(checks);
  const ok = exitCode === 0;

  return {
    exitCode,
    human: formatHuman(checks),
    json: {
      ok,
      checks: checks.map(({ name, status, detail, fix }) => ({ name, status, detail, fix })),
    },
  };
}
