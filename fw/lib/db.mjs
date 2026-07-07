// fw/lib/db.mjs — apertura de DB, schema, resolución de ruta, loadParams().
// Spec: docs/SPEC_CLI_CONTRACT.md §1-2, docs/SPEC_DATA_LAYER.md §1, docs/DECISIONS_LOG.md [DATA-03][ARCH-03]
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname, resolve, basename } from 'node:path';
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

export function getLegacyDbPath(root = process.cwd()) {
  return join(root, '.framework', 'fw.db');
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

/** path.resolve + minúsculas + separadores unificados (/) */
export function normalizeRootPath(root) {
  return resolve(root).replace(/\\/g, '/').toLowerCase();
}

/** slug = <nombre-carpeta-root>-<hash8> donde hash8 = sha256(ruta normalizada)[0:8] */
export function computeProjectSlug(root) {
  const normalized = normalizeRootPath(root);
  const folderName = basename(normalized) || 'root';
  const hash8 = createHash('sha256').update(normalized).digest('hex').slice(0, 8);
  return `${folderName}-${hash8}`;
}

export function getDefaultDataDir(root) {
  const localAppData = process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local');
  return join(localAppData, 'fw', computeProjectSlug(root));
}

/**
 * Resolución de ruta de datos: FW_DATA_DIR → config.json data_dir → %LOCALAPPDATA%\fw\<slug>.
 * Caso 3 (default): persiste data_dir en config.json si persistDefault es true.
 */
export function resolveDataDir(root = process.cwd(), { persistDefault = false } = {}) {
  if (process.env.FW_DATA_DIR) return process.env.FW_DATA_DIR;

  const cfg = readConfig(root);
  if (cfg.data_dir) return cfg.data_dir;

  const defaultDir = getDefaultDataDir(root);
  if (persistDefault) {
    writeConfig(root, { ...cfg, data_dir: defaultDir });
  }
  return defaultDir;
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

  params.dataDir = resolveDataDir(root, { persistDefault: true });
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
  migrateTasksSchema(db);
  return db;
}

/** Migración idempotente: columnas de costo en tasks (SPEC_DATA_LAYER §6). */
export function migrateTasksSchema(db) {
  const cols = new Set(db.prepare('PRAGMA table_info(tasks)').all().map((r) => r.name));
  if (!cols.has('tokens_in')) db.exec('ALTER TABLE tasks ADD COLUMN tokens_in INTEGER');
  if (!cols.has('tokens_out')) db.exec('ALTER TABLE tasks ADD COLUMN tokens_out INTEGER');
  if (!cols.has('costo_usd')) db.exec('ALTER TABLE tasks ADD COLUMN costo_usd REAL');
  if (!cols.has('costo_estimado')) db.exec('ALTER TABLE tasks ADD COLUMN costo_estimado INTEGER DEFAULT 0');
}

export const now = () => new Date().toISOString();
