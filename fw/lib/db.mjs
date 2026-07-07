// fw/lib/db.mjs — apertura de DB, schema, resolución de ruta, loadParams().
// Spec: docs/SPEC_CLI_CONTRACT.md §1-2, docs/DECISIONS_LOG.md [DATA-03][ARCH-03]
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIB_DIR = dirname(fileURLToPath(import.meta.url));
export const FW_ROOT = dirname(LIB_DIR);

function deepMerge(base, override) {
  if (typeof base !== 'object' || base === null) return override ?? base;
  if (typeof override !== 'object' || override === null) return base;
  const out = { ...base };
  for (const key of Object.keys(override)) {
    out[key] = deepMerge(base[key], override[key]);
  }
  return out;
}

export function getConfigPath(root = process.cwd()) {
  return join(root, '.framework', 'config.json');
}

export function readConfig(root = process.cwd()) {
  const cfgPath = getConfigPath(root);
  if (!existsSync(cfgPath)) return {};
  try {
    return JSON.parse(readFileSync(cfgPath, 'utf8'));
  } catch (err) {
    const e = new Error(`config.json ilegible en ${cfgPath}: ${err.message}`);
    e.code = 'DATA_ERROR';
    throw e;
  }
}

export function writeConfig(root, cfg) {
  const cfgPath = getConfigPath(root);
  const dir = dirname(cfgPath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
}

// loadParams(root): defaults.json (framework) <- overrides de .framework/config.json
// <- env vars puntuales (FW_OLLAMA_URL, FW_EMBED_MODEL, FW_EMBED_DIMS, FW_DATA_DIR).
// Spec: docs/SPEC_CLI_CONTRACT.md §2
export function loadParams(root = process.cwd()) {
  const defaults = JSON.parse(readFileSync(join(FW_ROOT, 'defaults.json'), 'utf8'));
  const cfg = readConfig(root);
  let params = deepMerge(defaults, cfg.overrides ?? {});

  if (process.env.FW_OLLAMA_URL) params = deepMerge(params, { embed: { ollama_url: process.env.FW_OLLAMA_URL } });
  if (process.env.FW_EMBED_MODEL) params = deepMerge(params, { embed: { model: process.env.FW_EMBED_MODEL } });
  if (process.env.FW_EMBED_DIMS) params = deepMerge(params, { embed: { dims: Number(process.env.FW_EMBED_DIMS) } });

  params.dataDir = process.env.FW_DATA_DIR ?? join(root, '.framework');
  return params;
}

export function openDb(params) {
  const dir = params.dataDir;
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  let db;
  try {
    db = new DatabaseSync(join(dir, 'fw.db'));
  } catch (err) {
    const e = new Error(`no se pudo abrir fw.db en ${dir}: ${err.message}`);
    e.code = 'DATA_ERROR';
    throw e;
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY, ts TEXT NOT NULL, task TEXT, tipo TEXT, clase TEXT,
      tier_score REAL, ejecutor TEXT, modelo TEXT,
      resultado TEXT CHECK(resultado IN ('aprobado','rechazado','escalado','abandonado')),
      intentos INTEGER DEFAULT 1, dur_min REAL, est_min REAL, archivos TEXT);
    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY, ts TEXT, task_id INTEGER, severidad TEXT, categoria TEXT, detalle TEXT);
    CREATE TABLE IF NOT EXISTS lessons (
      id INTEGER PRIMARY KEY, ts TEXT,
      kind TEXT CHECK(kind IN ('constraint','incident','pattern','preference')),
      text TEXT NOT NULL, source TEXT, floor REAL DEFAULT 0.1, weight REAL DEFAULT 1.0,
      last_used TEXT, embedding BLOB);
    CREATE TABLE IF NOT EXISTS interventions (
      id INTEGER PRIMARY KEY, ts TEXT, f_score REAL, modo TEXT, accion TEXT, f_after REAL, util INTEGER);
  `);
  return db;
}

export const now = () => new Date().toISOString();
