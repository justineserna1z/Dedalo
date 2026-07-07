// fw/lib/migrate.mjs — migra fw.db legacy (<root>/.framework/) a ubicación fuera de OneDrive.
// Spec: docs/SPEC_DATA_LAYER.md §1, docs/SPEC_CLI_CONTRACT.md §3-4
import { copyFileSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getLegacyDbPath, readConfig, writeConfig, resolveDataDir } from './db.mjs';

function dbHasData(dbPath) {
  if (!existsSync(dbPath)) return false;
  try {
    const db = new DatabaseSync(dbPath);
    const lessons = db.prepare('SELECT COUNT(*) AS n FROM lessons').get()?.n ?? 0;
    const tasks = db.prepare('SELECT COUNT(*) AS n FROM tasks').get()?.n ?? 0;
    db.close();
    return lessons > 0 || tasks > 0;
  } catch {
    return true;
  }
}

function runIntegrityCheck(dbPath) {
  const db = new DatabaseSync(dbPath);
  const rows = db.prepare('PRAGMA integrity_check').all();
  const integrity = rows[0]?.integrity_check ?? rows[0] ?? 'unknown';
  const lessons = db.prepare('SELECT COUNT(*) AS n FROM lessons').get()?.n ?? 0;
  db.close();
  return { integrity, lessons };
}

export function migrate(root) {
  const legacyPath = getLegacyDbPath(root);
  if (!existsSync(legacyPath)) {
    return {
      exitCode: 0,
      human: 'nada que migrar',
      json: { migrated: false, from: null, to: null, integrity: null, lessons: null },
    };
  }

  const destDir = resolveDataDir(root, { persistDefault: true });
  const destPath = join(destDir, 'fw.db');

  if (dbHasData(destPath)) {
    return {
      exitCode: 3,
      human: `ya existe una base de datos con datos en ${destPath}; migración abortada (no se fusiona ni sobrescribe)`,
      json: {
        migrated: false,
        from: legacyPath,
        to: destPath,
        integrity: null,
        lessons: null,
        error: 'destino_con_datos',
      },
    };
  }

  mkdirSync(destDir, { recursive: true });
  if (existsSync(destPath)) unlinkSync(destPath);
  copyFileSync(legacyPath, destPath);

  let integrity;
  let lessons;
  try {
    ({ integrity, lessons } = runIntegrityCheck(destPath));
  } catch (err) {
    if (existsSync(destPath)) unlinkSync(destPath);
    return {
      exitCode: 3,
      human: `integrity_check falló al abrir la copia: ${err.message}; legacy conservada en ${legacyPath}`,
      json: { migrated: false, from: legacyPath, to: destPath, integrity: 'error', lessons: null },
    };
  }

  if (integrity !== 'ok') {
    if (existsSync(destPath)) unlinkSync(destPath);
    return {
      exitCode: 3,
      human: `integrity_check devolvió "${integrity}"; legacy conservada en ${legacyPath}`,
      json: { migrated: false, from: legacyPath, to: destPath, integrity, lessons },
    };
  }

  unlinkSync(legacyPath);
  const cfg = readConfig(root);
  cfg.data_dir = destDir;
  writeConfig(root, cfg);

  return {
    exitCode: 0,
    human: `migrado: ${legacyPath} → ${destPath} (${lessons} lecciones, integrity ok)`,
    json: { migrated: true, from: legacyPath, to: destPath, integrity: 'ok', lessons },
  };
}
