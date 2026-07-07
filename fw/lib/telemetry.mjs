// fw/lib/telemetry.mjs — config, task-start/close, review-add, status.
// Spec: docs/DECISIONS_LOG.md [DATA-02] (fw.db es el único almacén de telemetría)
import { readConfig, writeConfig, now } from './db.mjs';

export function configCmd(root, pos) {
  const cfg = readConfig(root);
  if (pos[0] === 'telemetry') {
    if (pos[1]) {
      if (!['off', 'local-only', 'aggregate'].includes(pos[1])) {
        return {
          exitCode: 1,
          human: 'valor inválido. Usa: off | local-only | aggregate',
          json: { error: 'valor inválido', code: 'usage_error' },
        };
      }
      cfg.telemetry_sharing = pos[1];
      cfg.telemetry_sharing_set_at = now();
      writeConfig(root, cfg);
      return { exitCode: 0, human: `telemetry_sharing = ${pos[1]}`, json: { telemetry_sharing: pos[1] } };
    }
    const value = cfg.telemetry_sharing ?? null;
    return {
      exitCode: 0,
      human: `telemetry_sharing = ${value ?? '(sin definir — se pedirá en el primer uso)'}`,
      json: { telemetry_sharing: value },
    };
  }
  return { exitCode: 0, human: JSON.stringify(cfg, null, 2), json: cfg };
}

export function taskStart(root, flags) {
  const cfg = readConfig(root);
  cfg._open_task = { task: flags.task, started_at: now() };
  writeConfig(root, cfg);
  return {
    exitCode: 0,
    human: `tarea ${flags.task} abierta a las ${cfg._open_task.started_at} (ventana para captura automática de tokens)`,
    json: { task: flags.task, started_at: cfg._open_task.started_at },
  };
}

export function taskClose(db, flags) {
  const info = db.prepare(`INSERT INTO tasks (ts,task,tipo,clase,tier_score,ejecutor,modelo,resultado,intentos,dur_min,est_min,archivos)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(now(), flags.task ?? null, flags.tipo ?? null, flags.clase ?? null,
      flags['tier-score'] ? Number(flags['tier-score']) : null,
      flags.ejecutor ?? null, flags.modelo ?? null, flags.resultado ?? 'aprobado',
      Number(flags.intentos ?? 1), flags.dur ? Number(flags.dur) : null,
      flags.est ? Number(flags.est) : null, flags.archivos ?? null);
  return { exitCode: 0, human: 'telemetría registrada', json: { id: Number(info.lastInsertRowid) } };
}

export function reviewAdd(db, flags, detalle) {
  const info = db.prepare(`INSERT INTO reviews (ts,task_id,severidad,categoria,detalle) VALUES (?,?,?,?,?)`)
    .run(now(), flags.task ? Number(flags.task) : null, flags.severidad ?? 'media',
      flags.categoria ?? null, detalle || null);
  return { exitCode: 0, human: 'review registrada', json: { id: Number(info.lastInsertRowid) } };
}

export function status(db) {
  const t = db.prepare(`SELECT modelo,tipo,COUNT(*) n,
      SUM(resultado='aprobado') ok, AVG(dur_min/NULLIF(est_min,0)) desvio
      FROM tasks GROUP BY modelo,tipo`).all();
  const l = db.prepare(`SELECT kind,COUNT(*) n, SUM(embedding IS NOT NULL) emb FROM lessons GROUP BY kind`).all();
  const lines = ['— tasas por (modelo × tipo):'];
  for (const r of t) lines.push(`  ${r.modelo ?? '?'} × ${r.tipo ?? '?'}: ${r.ok}/${r.n} aprobadas, desvío ×${r.desvio?.toFixed(2) ?? '—'}`);
  lines.push('— lecciones:');
  for (const r of l) lines.push(`  ${r.kind}: ${r.n} (${r.emb} con embedding)`);
  return { exitCode: 0, human: lines.join('\n'), json: { tasks: t, lessons: l } };
}
