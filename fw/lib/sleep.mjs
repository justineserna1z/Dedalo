// fw/lib/sleep.mjs — ciclo nocturno: embed, dedup, decay, export, integrity.
// Spec: docs/SPEC_DATA_LAYER.md §4
// NOTA v1: promoción a global.db (lecciones usadas en ≥2 proyectos) queda FUERA de v1.
import { appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fromBlob, cosine } from './embed.mjs';
import { embedPending } from './lessons.mjs';
import { exportDb, getExportDir } from './export.mjs';
import { now, rebuildLessonsFts } from './db.mjs';

function sleepLog(dataDir, line) {
  const logPath = join(dataDir, 'sleep.log');
  appendFileSync(logPath, `[${now()}] ${line}\n`, 'utf8');
}

function daysSince(isoDate, clock = Date.now) {
  if (!isoDate) return 365;
  return (clock() - new Date(isoDate).getTime()) / (24 * 60 * 60 * 1000);
}

function decayWeight(weight, floor, lastUsed, tau, clock) {
  const days = daysSince(lastUsed, clock);
  return Math.max(floor, weight * Math.exp(-days / tau));
}

/** Encuentra pares de lecciones con coseno >= umbral. */
export function findDedupPairs(rows, threshold) {
  const pairs = [];
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i];
      const b = rows[j];
      if (!a.embedding || !b.embedding) continue;
      const sim = cosine(fromBlob(a.embedding), fromBlob(b.embedding));
      // sim === null: dimensiones distintas (embeddings de modelos distintos
      // conviviendo). No son comparables, así que no se pueden deduplicar.
      if (sim !== null && sim >= threshold) pairs.push({ a, b, sim });
    }
  }
  return pairs;
}

export function pickSurvivor(a, b) {
  const scoreA = a.weight * a.floor;
  const scoreB = b.weight * b.floor;
  return scoreA >= scoreB ? { survivor: a, removed: b } : { survivor: b, removed: a };
}

export function computeDecays(rows, params, clock = Date.now) {
  const tau = params.sleep.decay_tau_days;
  return rows.map((r) => {
    const ref = r.last_used ?? r.ts;
    const newWeight = decayWeight(r.weight, r.floor, ref, tau, clock);
    return { id: r.id, kind: r.kind, old: r.weight, new: newWeight, changed: Math.abs(newWeight - r.weight) > 0.001 };
  });
}

export async function sleep(root, params, db, { dryRun = false } = {}) {
  const log = (msg) => sleepLog(params.dataDir, msg);
  const lines = [];
  const json = { dry_run: dryRun, steps: {} };

  // 1. embed-pending
  if (dryRun) {
    const pending = db.prepare('SELECT COUNT(*) n FROM lessons WHERE embedding IS NULL').get().n;
    lines.push(`[dry-run] embed-pending: ${pending} lección(es) sin embedding`);
    json.steps.embed = { pending, applied: 0 };
  } else {
    const embedResult = await embedPending(db, params);
    lines.push(`embed-pending: ${embedResult.human}`);
    log(`embed-pending: ${embedResult.json.completed}/${embedResult.json.total}`);
    json.steps.embed = embedResult.json;
  }

  // 2. DEDUP
  const allLessons = db.prepare('SELECT id,kind,text,floor,weight,embedding FROM lessons WHERE embedding IS NOT NULL').all();
  const pairs = findDedupPairs(allLessons, params.lessons.dedup_cosine);
  const mergedIds = new Set();
  const merges = [];

  for (const { a, b, sim } of pairs) {
    if (mergedIds.has(a.id) || mergedIds.has(b.id)) continue;
    const { survivor, removed } = pickSurvivor(a, b);
    const newWeight = Math.min(survivor.weight + params.lessons.use_boost, params.lessons.weight_max);
    merges.push({ survivor: survivor.id, removed: removed.id, sim, newWeight });
    mergedIds.add(removed.id);
    if (!dryRun) {
      db.prepare('UPDATE lessons SET weight=? WHERE id=?').run(newWeight, survivor.id);
      db.prepare('DELETE FROM lessons WHERE id=?').run(removed.id);
      log(`dedup: fusionó #${removed.id} → #${survivor.id} (coseno ${sim.toFixed(3)}, weight→${newWeight.toFixed(3)})`);
    }
  }

  lines.push(`${dryRun ? '[dry-run] ' : ''}dedup: ${merges.length} fusión(es)`);
  for (const m of merges) {
    lines.push(`  #${m.removed} → #${m.survivor} (coseno ${m.sim.toFixed(3)})`);
  }
  json.steps.dedup = { merges: merges.length, details: merges };

  // 3. DECAY
  const decayRows = db.prepare('SELECT id,kind,floor,weight,last_used,ts FROM lessons').all();
  const decays = computeDecays(decayRows, params);
  const changedDecays = decays.filter((d) => d.changed);
  if (!dryRun) {
    const stmt = db.prepare('UPDATE lessons SET weight=? WHERE id=?');
    for (const d of changedDecays) {
      stmt.run(d.new, d.id);
      log(`decay: #${d.id} weight ${d.old.toFixed(3)} → ${d.new.toFixed(3)}`);
    }
  }
  lines.push(`${dryRun ? '[dry-run] ' : ''}decay: ${changedDecays.length} lección(es) ajustada(s)`);
  json.steps.decay = { changed: changedDecays.length, details: changedDecays };

  // 3b. Reconstruir el índice FTS tras las escrituras masivas de dedup/decay
  // (AUDIT-01 F2.1): el dedup borra filas y de eso depende la búsqueda sin Ollama.
  if (!dryRun) {
    rebuildLessonsFts(db);
    json.steps.fts = { rebuilt: true };
  }

  // 4. export
  if (dryRun) {
    lines.push('[dry-run] export: omitido');
    json.steps.export = { skipped: true };
  } else {
    const exportDir = getExportDir(root, params);
    const exported = exportDb(db, exportDir);
    lines.push(`export: ${exported.lessons} lecciones, ${exported.tasks} tareas → ${exportDir}`);
    log(`export: ${exported.lessons} lecciones, ${exported.tasks} tareas`);
    json.steps.export = exported;
  }

  // 5. integrity_check
  const check = db.prepare('PRAGMA integrity_check').get();
  const ok = check.integrity_check === 'ok';
  lines.push(`integrity_check: ${check.integrity_check}`);
  json.steps.integrity = { ok, result: check.integrity_check };
  if (!ok) log(`integrity_check FALLO: ${check.integrity_check}`);

  const human = lines.join('\n');
  if (!dryRun) log(`sleep completado — ${merges.length} dedups, ${changedDecays.length} decays`);

  return {
    exitCode: ok ? 0 : 3,
    human,
    json,
  };
}
