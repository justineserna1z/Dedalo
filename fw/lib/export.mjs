// fw/lib/export.mjs — export/rebuild de memoria institucional en JSONL.
// Spec: docs/SPEC_DATA_LAYER.md §1 y §5, docs/DECISIONS_LOG.md [DATA-02]
import { mkdirSync, existsSync, readFileSync, writeFileSync, copyFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { openDb, rebuildLessonsFts } from './db.mjs';
import { embedPending } from './lessons.mjs';

export const LESSON_COLUMNS = ['id', 'ts', 'kind', 'text', 'source', 'floor', 'weight', 'last_used'];
export const TASK_COLUMNS = [
  'id', 'ts', 'task', 'tipo', 'clase', 'tier_score', 'ejecutor', 'modelo',
  'resultado', 'intentos', 'dur_min', 'est_min', 'archivos',
  'tokens_in', 'tokens_out', 'costo_usd', 'costo_estimado',
];

export function getExportDir(root, params) {
  return join(root, params.export.dir);
}

function writeJsonl(filePath, rows) {
  const content = rows.map((row) => JSON.stringify(row)).join('\n') + (rows.length ? '\n' : '');
  writeFileSync(filePath, content, 'utf8');
}

function readJsonl(filePath) {
  if (!existsSync(filePath)) return [];
  const raw = readFileSync(filePath, 'utf8').trim();
  if (!raw) return [];
  return raw.split('\n').map((line) => JSON.parse(line));
}

export function exportDb(db, exportDir) {
  mkdirSync(exportDir, { recursive: true });

  const lessons = db.prepare(
    `SELECT ${LESSON_COLUMNS.join(', ')} FROM lessons ORDER BY id`,
  ).all();
  const tasks = db.prepare(
    `SELECT ${TASK_COLUMNS.join(', ')} FROM tasks ORDER BY id`,
  ).all();

  const lessonsPath = join(exportDir, 'lessons.jsonl');
  const tasksPath = join(exportDir, 'tasks.jsonl');
  writeJsonl(lessonsPath, lessons);
  writeJsonl(tasksPath, tasks);

  return { lessons: lessons.length, tasks: tasks.length, path: exportDir };
}

function insertLessons(db, rows) {
  const cols = LESSON_COLUMNS;
  const placeholders = cols.map(() => '?').join(', ');
  const stmt = db.prepare(
    `INSERT INTO lessons (${cols.join(', ')}, embedding) VALUES (${placeholders}, NULL)`,
  );
  for (const row of rows) {
    stmt.run(...cols.map((c) => row[c] ?? null));
  }
}

function insertTasks(db, rows) {
  const cols = TASK_COLUMNS;
  const placeholders = cols.map(() => '?').join(', ');
  const stmt = db.prepare(`INSERT INTO tasks (${cols.join(', ')}) VALUES (${placeholders})`);
  for (const row of rows) {
    stmt.run(...cols.map((c) => row[c] ?? null));
  }
}

export function rebuildFromExport(exportDir, params, { force = false } = {}) {
  const lessonsPath = join(exportDir, 'lessons.jsonl');
  const tasksPath = join(exportDir, 'tasks.jsonl');
  const lessons = readJsonl(lessonsPath);
  const tasks = readJsonl(tasksPath);

  const dbPath = join(params.dataDir, 'fw.db');
  const existingLessons = existsSync(dbPath)
    ? (() => {
        const db = openDb(params);
        try {
          return db.prepare('SELECT COUNT(*) AS n FROM lessons').get().n;
        } finally {
          db.close();
        }
      })()
    : 0;

  if (existingLessons > 0 && !force) {
    return {
      exitCode: 3,
      human: `fw.db ya tiene ${existingLessons} lección(es) en ${params.dataDir} — usar --force para reemplazar`,
      json: { error: 'db_con_datos', lessons: existingLessons, force_required: true },
    };
  }

  if (existsSync(dbPath) && force) {
    copyFileSync(dbPath, `${dbPath}.bak`);
    unlinkSync(dbPath);
  }

  const db = openDb(params);
  try {
    db.exec('DELETE FROM lessons; DELETE FROM tasks;');
    if (lessons.length) insertLessons(db, lessons);
    if (tasks.length) insertTasks(db, tasks);
    // Escritura masiva: los triggers ya sincronizaron fila por fila, pero un
    // rebuild explícito garantiza que la búsqueda degradada siga funcionando
    // aunque el fw.db de origen no tuviera el índice (AUDIT-01 F2.1).
    rebuildLessonsFts(db);
  } finally {
    db.close();
  }

  return { lessons: lessons.length, tasks: tasks.length, exportDir };
}

export async function exportCmd(root, params, db) {
  const exportDir = getExportDir(root, params);
  const result = exportDb(db, exportDir);
  return {
    exitCode: 0,
    human: `exportado: ${result.lessons} lecciones, ${result.tasks} tareas → ${exportDir}`,
    json: result,
  };
}

export async function rebuildCmd(root, params, { force = false } = {}) {
  const exportDir = getExportDir(root, params);
  if (!existsSync(exportDir)) {
    return {
      exitCode: 3,
      human: `no existe ${exportDir} — correr fw export primero`,
      json: { error: 'export_dir_missing', path: exportDir },
    };
  }

  const rebuilt = rebuildFromExport(exportDir, params, { force });
  if (rebuilt.exitCode === 3) return rebuilt;

  const db = openDb(params);
  let embedResult;
  try {
    embedResult = await embedPending(db, params);
  } finally {
    db.close();
  }

  const embedded = embedResult.json.completed;
  const pending = embedResult.json.total - embedResult.json.completed;
  const exitCode = pending > 0 ? 2 : 0;

  let human = `reconstruido: ${rebuilt.lessons} lecciones, ${rebuilt.tasks} tareas en ${params.dataDir}`;
  if (embedded > 0) human += `\n${embedded} embeddings completados`;
  if (pending > 0) human += `\n${pending} pendientes — correr fw embed-pending`;

  return {
    exitCode,
    human,
    json: {
      lessons: rebuilt.lessons,
      tasks: rebuilt.tasks,
      embedded,
      pending,
    },
  };
}
