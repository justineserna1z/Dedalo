// fw/lib/telemetry.mjs — config, task-start/close, review-add, status.
// Spec: docs/DECISIONS_LOG.md [DATA-02], docs/SPEC_DATA_LAYER.md §6
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readConfig, writeConfig, now, FW_ROOT } from './db.mjs';
import { importClaudeTranscriptTokens } from './transcript.mjs';

let _modelPrices = null;

export function loadModelPrices() {
  if (!_modelPrices) {
    const models = JSON.parse(readFileSync(join(FW_ROOT, 'models.json'), 'utf8'));
    _modelPrices = models.prices_per_M_usd ?? {};
  }
  return _modelPrices;
}

/** Calcula costo USD; null si precio desconocido (nunca inventar). */
export function computeCostUsd(modelo, tokensIn, tokensOut, prices = loadModelPrices()) {
  const p = prices[modelo];
  if (!p || p.in == null || p.out == null) return null;
  return (tokensIn / 1_000_000) * p.in + (tokensOut / 1_000_000) * p.out;
}

function resolveTokens(root, params, flags) {
  const manualIn = flags['tokens-in'] != null ? Number(flags['tokens-in']) : null;
  const manualOut = flags['tokens-out'] != null ? Number(flags['tokens-out']) : null;
  if (manualIn != null || manualOut != null) {
    return {
      tokensIn: manualIn ?? 0,
      tokensOut: manualOut ?? 0,
      costoEstimado: 0,
      importNote: 'manual',
    };
  }

  const cfg = readConfig(root);
  const open = cfg._open_task;
  if (!open?.started_at) {
    return { tokensIn: null, tokensOut: null, costoEstimado: 0, importNote: 'sin ventana task-start' };
  }

  const end = now();
  const imported = importClaudeTranscriptTokens(root, open.started_at, end);
  if (imported.tokensIn > 0 || imported.tokensOut > 0) {
    return {
      tokensIn: imported.tokensIn,
      tokensOut: imported.tokensOut,
      costoEstimado: 0,
      importNote: `auto-import ${imported.source} (${imported.messages ?? 0} msgs)`,
    };
  }

  if (!params.cost.estimate_enabled) {
    return {
      tokensIn: null,
      tokensOut: null,
      costoEstimado: 0,
      importNote: imported.reason ?? 'sin tokens',
    };
  }

  const dur = flags.dur ? Number(flags.dur) : null;
  const clase = flags.clase ?? 'estandar';
  const rate = params.cost.estimate_tokens_per_min?.[clase]
    ?? params.cost.estimate_tokens_per_min?.estandar
    ?? 2000;
  if (!dur || dur <= 0) {
    return { tokensIn: null, tokensOut: null, costoEstimado: 0, importNote: 'sin dur para estimar' };
  }

  const estTokens = Math.round(dur * rate);
  return {
    tokensIn: estTokens,
    tokensOut: Math.round(estTokens * 0.15),
    costoEstimado: 1,
    importNote: `estimado por duración×clase (${clase}, ${rate} tok/min)`,
  };
}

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

export function taskClose(db, root, params, flags) {
  const modelo = flags.modelo ?? null;
  const { tokensIn, tokensOut, costoEstimado, importNote } = resolveTokens(root, params, flags);
  const costoUsd = (tokensIn != null && tokensOut != null && modelo)
    ? computeCostUsd(modelo, tokensIn, tokensOut)
    : null;

  const info = db.prepare(`INSERT INTO tasks (ts,task,tipo,clase,tier_score,ejecutor,modelo,resultado,intentos,dur_min,est_min,archivos,tokens_in,tokens_out,costo_usd,costo_estimado)
              VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(now(), flags.task ?? null, flags.tipo ?? null, flags.clase ?? null,
      flags['tier-score'] ? Number(flags['tier-score']) : null,
      flags.ejecutor ?? null, modelo, flags.resultado ?? 'aprobado',
      Number(flags.intentos ?? 1), flags.dur ? Number(flags.dur) : null,
      flags.est ? Number(flags.est) : null, flags.archivos ?? null,
      tokensIn, tokensOut, costoUsd, costoEstimado);

  const cfg = readConfig(root);
  if (cfg._open_task) {
    delete cfg._open_task;
    writeConfig(root, cfg);
  }

  const parts = ['telemetría registrada'];
  if (tokensIn != null) {
    parts.push(`tokens: ${tokensIn} in / ${tokensOut} out${costoEstimado ? ' (estimado)' : ''}`);
    if (costoUsd != null) parts.push(`costo: $${costoUsd.toFixed(4)}`);
    else if (tokensIn > 0) parts.push('costo: desconocido (sin precio en models.json)');
  } else {
    parts.push(`tokens: no capturados (${importNote})`);
  }

  return {
    exitCode: 0,
    human: parts.join(' — '),
    json: {
      id: Number(info.lastInsertRowid),
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      costo_usd: costoUsd,
      costo_estimado: costoEstimado,
      import_note: importNote,
    },
  };
}

export function reviewAdd(db, flags, detalle) {
  const info = db.prepare(`INSERT INTO reviews (ts,task_id,severidad,categoria,detalle) VALUES (?,?,?,?,?)`)
    .run(now(), flags.task ? Number(flags.task) : null, flags.severidad ?? 'media',
      flags.categoria ?? null, detalle || null);
  return { exitCode: 0, human: 'review registrada', json: { id: Number(info.lastInsertRowid) } };
}

function formatCostLine(r) {
  if (r.tokens_in == null && r.tokens_out == null) return null;
  const est = r.costo_estimado ? ' (estimado)' : '';
  const cost = r.costo_usd != null ? `, $${r.costo_usd.toFixed(4)}${est}` : `, costo desconocido${est}`;
  return `tokens ${r.tokens_in ?? 0}/${r.tokens_out ?? 0}${cost}`;
}

export function status(db) {
  const t = db.prepare(`SELECT modelo,tipo,COUNT(*) n,
      SUM(resultado='aprobado') ok, AVG(dur_min/NULLIF(est_min,0)) desvio,
      SUM(tokens_in) tok_in, SUM(tokens_out) tok_out,
      SUM(costo_usd) costo_real, SUM(CASE WHEN costo_estimado=1 THEN costo_usd ELSE 0 END) costo_est
      FROM tasks GROUP BY modelo,tipo`).all();
  const l = db.prepare(`SELECT kind,COUNT(*) n, SUM(embedding IS NOT NULL) emb FROM lessons GROUP BY kind`).all();
  const lines = ['— tasas por (modelo × tipo):'];
  for (const r of t) {
    let line = `  ${r.modelo ?? '?'} × ${r.tipo ?? '?'}: ${r.ok}/${r.n} aprobadas, desvío ×${r.desvio?.toFixed(2) ?? '—'}`;
    if (r.tok_in != null || r.tok_out != null) {
      const costParts = [];
      if (r.costo_real != null) costParts.push(`$${r.costo_real.toFixed(4)} real`);
      if (r.costo_est > 0) costParts.push(`$${r.costo_est.toFixed(4)} estimado`);
      line += `, tokens ${r.tok_in ?? 0}/${r.tok_out ?? 0}`;
      if (costParts.length) line += ` (${costParts.join(', ')})`;
    }
    lines.push(line);
  }
  lines.push('— lecciones:');
  for (const r of l) lines.push(`  ${r.kind}: ${r.n} (${r.emb} con embedding)`);
  return { exitCode: 0, human: lines.join('\n'), json: { tasks: t, lessons: l } };
}

// Re-export para tests
export { formatCostLine };
