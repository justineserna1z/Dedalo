// fw/lib/handoff.mjs — snapshot de sesion en caliente para saltar de editor.
// Spec: docs/SPEC_HANDOFF.md
import { existsSync, readFileSync, writeFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { now } from './db.mjs';

const MD_NAME = 'HANDOFF_SESSION.md';
const MAX_FILES = 20;

function sessionPath(root) {
  return join(root, '.framework', 'session.json');
}

function mdPath(root) {
  return join(root, MD_NAME);
}

// Rutas propias del handoff (relativas al root, con /) — nunca cuentan como "sin commitear":
// de lo contrario cada `handoff --auto` volvería a marcar el repo como sucio por su propio snapshot.
// Cuando `.framework/` es enteramente nuevo (sin trackear), git lo reporta como directorio
// (`?? .framework/`) en vez de listar `session.json` — por eso el chequeo es por prefijo.
function isOwnPath(relPath) {
  return relPath === MD_NAME || relPath === '.framework/session.json' || relPath.startsWith('.framework/');
}

/** Estado de git local: branch + conteo/lista de archivos sin commitear. Nunca lee el diff completo. */
export function gitStatusSummary(root) {
  try {
    const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    const porcelain = execFileSync('git', ['status', '--porcelain'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const lines = porcelain
      .split('\n')
      .filter((l) => l.length > 0)
      .filter((l) => !isOwnPath(l.slice(3).trim().replace(/\\/g, '/')));
    const files = lines.slice(0, MAX_FILES).map((l) => l.slice(3).trim());
    return { ok: true, branch, total: lines.length, files };
  } catch {
    return { ok: false, branch: null, total: 0, files: [] };
  }
}

function readSession(root) {
  const p = sessionPath(root);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch (err) {
    const e = new Error(`session.json corrupto en ${p}: no se pudo parsear como JSON (${err.message})`);
    e.code = 'DATA_ERROR';
    throw e;
  }
}

function writeSessionFile(root, session) {
  const p = sessionPath(root);
  const dir = dirname(p);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(p, JSON.stringify(session, null, 2));
}

function renderMarkdown(session) {
  const gitLine = session.git.ok
    ? `**Branch:** \`${session.git.branch}\` — ${session.git.total} archivo(s) sin commitear` +
      (session.git.files.length ? `:\n${session.git.files.map((f) => `  - ${f}`).join('\n')}` : '')
    : '**Git:** no disponible (sin repo o `git` no encontrado) — estado de archivos no registrado.';

  return [
    '<!-- GENERADO por `cetro handoff`. NO EDITAR A MANO. -->',
    '',
    '# Handoff de sesión',
    '',
    `> Última actualización: ${session.timestamp} (origen: ${session.editor_origen})`,
    '',
    gitLine,
    '',
    '## Ticket',
    session.ticket || '_(sin ticket asociado)_',
    '',
    '## Plan',
    session.plan || '_(sin plan registrado)_',
    '',
    '## Próximo paso',
    session.next,
    '',
    '## Nota de sesión',
    session.nota || '_(sin nota)_',
    '',
  ].join('\n');
}

/** Escritura manual o --auto. --auto nunca inventa plan/next/nota/ticket: conserva lo previo. */
export function handoffWrite(root, flags = {}) {
  if (!flags.auto && !flags.next) {
    return {
      exitCode: 1,
      human: 'falta --next (próximo paso obligatorio para guardar un handoff)',
      json: { error: 'falta --next', code: 'usage_error' },
    };
  }

  let prev;
  try {
    prev = readSession(root) ?? {};
  } catch (err) {
    if (err.code === 'DATA_ERROR') {
      return {
        exitCode: 3,
        human: `session.json corrupto en ${sessionPath(root)} — no se pudo parsear como JSON`,
        json: { error: err.message, code: 'data_error' },
      };
    }
    throw err;
  }
  const git = gitStatusSummary(root);

  const session = {
    timestamp: now(),
    editor_origen: flags.editor ?? prev.editor_origen ?? 'desconocido',
    git,
    plan: flags.auto ? (prev.plan ?? null) : (flags.plan ?? null),
    next: flags.auto ? (prev.next ?? '(sin definir aún)') : flags.next,
    nota: flags.auto ? (prev.nota ?? null) : (flags.nota ?? null),
    ticket: flags.auto ? (prev.ticket ?? null) : (flags.ticket ?? null),
  };

  writeSessionFile(root, session);
  writeFileSync(mdPath(root), renderMarkdown(session));

  const exitCode = git.ok ? 0 : 2;
  const human = git.ok
    ? `handoff guardado — branch ${git.branch}, ${git.total} archivo(s) sin commitear`
    : 'handoff guardado — sin git (no se registró estado de archivos)';
  return { exitCode, human, json: { ok: true, session } };
}

export function handoffShow(root) {
  let session;
  try {
    session = readSession(root);
  } catch (err) {
    if (err.code === 'DATA_ERROR') {
      return {
        exitCode: 3,
        human: `session.json corrupto en ${sessionPath(root)} — no se pudo parsear como JSON`,
        json: { error: err.message, code: 'data_error' },
      };
    }
    throw err;
  }
  if (!session) {
    return { exitCode: 0, human: 'no hay handoff pendiente', json: { exists: false } };
  }
  return { exitCode: 0, human: renderMarkdown(session), json: { exists: true, session } };
}

export function handoffClear(root) {
  let removed = 0;
  for (const p of [sessionPath(root), mdPath(root)]) {
    if (existsSync(p)) {
      unlinkSync(p);
      removed++;
    }
  }
  return {
    exitCode: 0,
    human: removed ? `handoff eliminado (${removed} archivo(s))` : 'no había handoff que limpiar',
    json: { removed },
  };
}
