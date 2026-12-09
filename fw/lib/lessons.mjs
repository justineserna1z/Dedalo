// fw/lib/lessons.mjs — add/search/embed-pending sobre la tabla lessons.
// Spec: docs/SPEC_CLI_CONTRACT.md §3-4 (cada función devuelve {exitCode, human, json})
import { embed, toBlob, fromBlob, cosine } from './embed.mjs';
import { now } from './db.mjs';

export async function lessonAdd(db, params, { text, kind, source }) {
  if (!text) {
    return {
      exitCode: 1,
      human: 'uso: fw lesson-add [--kind constraint|incident|pattern|preference] "texto"',
      json: { error: 'texto requerido', code: 'usage_error' },
    };
  }
  const k = kind ?? 'pattern';
  const floor = k === 'constraint' ? params.lessons.floor_constraint : params.lessons.floor_default;
  const emb = await embed(text, params);
  // Procedencia del vector (F1.3): sin model+dims no se puede distinguir
  // "no hay nada que recordar" de "cambiaste el modelo y perdiste el acceso".
  const info = db.prepare(
    `INSERT INTO lessons (ts,kind,text,source,floor,embedding,embed_model,embed_dims) VALUES (?,?,?,?,?,?,?,?)`,
  ).run(
    now(), k, text, source ?? 'manual', floor,
    emb ? toBlob(emb) : null,
    emb ? params.embed.model : null,
    emb ? emb.length : null,
  );
  const embedded = emb !== null;
  return {
    exitCode: embedded ? 0 : 2,
    human: `lección guardada (${k}${embedded ? `, embedding ${params.embed.dims}d` : ', SIN embedding — correr fw embed-pending'})`,
    json: { id: Number(info.lastInsertRowid), kind: k, embedded },
  };
}

/**
 * Tokeniza la consulta como lo hace `unicode61`: runs de letras/dígitos.
 * Al descartar todo lo demás, cada término se puede citar sin escapar nada y
 * la expresión MATCH nunca puede tener un error de sintaxis FTS5.
 */
export function ftsTerms(query) {
  return String(query ?? '').match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Expresión MATCH: términos unidos por OR; bm25() se encarga del ranking. */
export function ftsMatchExpr(query) {
  const terms = ftsTerms(query);
  return terms.length ? terms.map((t) => `"${t}"`).join(' OR ') : null;
}

export async function lessonsSearch(db, params, { query, k, noBoost = false }) {
  const topK = k ?? params.lessons.search_top_k;
  const q = await embed(query, params);
  let results;
  let degraded = false;
  let incompatible = 0;
  let incompatibleDetail = [];

  if (q) {
    const rows = db.prepare(
      `SELECT id,kind,text,floor,weight,embedding,embed_model,embed_dims FROM lessons`,
    ).all();
    const scored = [];
    const seen = new Map();
    for (const r of rows) {
      if (!r.embedding) continue;
      const sim = cosine(q, fromBlob(r.embedding));
      if (sim === null) {
        // Dimensiones desalineadas: el vector es ilegible con la config actual.
        incompatible++;
        const dims = r.embed_dims ?? r.embedding.length / 4;
        const key = `${r.embed_model ?? '(desconocido)'}/${dims}d`;
        seen.set(key, (seen.get(key) ?? 0) + 1);
        continue;
      }
      scored.push({ ...r, score: sim * Math.max(r.weight, r.floor) });
    }
    incompatibleDetail = [...seen].map(([origen, n]) => ({ origen, n }));
    results = scored
      .filter((r) => r.score > params.lessons.search_min_score)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  } else {
    // Camino degradado (sin Ollama): FTS5 real, no LIKE de la primera palabra.
    // El ranking bm25() es negativo (más negativo = mejor), así que se invierte
    // y se multiplica por MAX(weight, floor) para conservar la misma ponderación
    // que usa el camino con embeddings. Ojo: la escala NO es comparable con el
    // coseno, por eso aquí no se aplica `search_min_score`.
    degraded = true;
    const expr = ftsMatchExpr(query);
    results = expr === null ? [] : db.prepare(`
      SELECT l.id, l.kind, l.text,
             (-bm25(lessons_fts)) * MAX(l.weight, l.floor) AS score
      FROM lessons_fts JOIN lessons l ON l.id = lessons_fts.rowid
      WHERE lessons_fts MATCH ?
      ORDER BY score DESC
      LIMIT ?
    `).all(expr, topK);
  }

  if (results.length && !noBoost) {
    const ids = results.map((r) => r.id);
    db.prepare(`UPDATE lessons SET last_used=?, weight=MIN(weight+${params.lessons.use_boost},${params.lessons.weight_max}) WHERE id IN (${ids.join(',')})`).run(now());
  }

  // El score se muestra solo en el camino con embeddings: ahí es un coseno
  // ponderado, acotado y comparable entre consultas. El del camino degradado es
  // bm25, cuya escala depende del corpus (con una sola lección el IDF colapsa y
  // un match perfecto imprimiría "0.000"). Va en el JSON —define el orden— pero
  // no se muestra como si fuera la misma métrica.
  const showScore = !degraded;
  let human = results.length
    ? results.map((r) => `[${r.kind}${showScore && r.score != null ? ' ' + r.score.toFixed(3) : ''}] ${r.text}`).join('\n')
    : '(sin lecciones relevantes)';

  if (incompatible > 0) {
    const origenes = incompatibleDetail.map((d) => `${d.n}×${d.origen}`).join(', ');
    human += `\n⚠ ${incompatible} lección(es) descartada(s) por embedding incompatible con `
      + `${params.embed.model}/${params.embed.dims}d (${origenes}).`
      + `\n  → restaurar embed.model/embed.dims previos, o re-generar: `
      + `UPDATE lessons SET embedding=NULL; luego fw embed-pending`;
  }

  return {
    // exit 2 = degradado. Descartar lecciones por incompatibilidad TAMBIÉN es
    // degradación: devolver 0 aquí es el bug H-6 que este código cierra.
    exitCode: degraded || incompatible > 0 ? 2 : 0,
    human,
    json: {
      results: results.map(({ embedding, ...r }) => r),
      ...(incompatible > 0 ? { incompatible, incompatible_detail: incompatibleDetail } : {}),
    },
  };
}

export async function embedPending(db, params) {
  const rows = db.prepare(`SELECT id,text FROM lessons WHERE embedding IS NULL`).all();
  let n = 0;
  for (const row of rows) {
    const e = await embed(row.text, params);
    if (e) {
      db.prepare(`UPDATE lessons SET embedding=?, embed_model=?, embed_dims=? WHERE id=?`)
        .run(toBlob(e), params.embed.model, e.length, row.id);
      n++;
    }
  }
  const degraded = rows.length > 0 && n < rows.length;
  return {
    exitCode: degraded ? 2 : 0,
    human: `${n}/${rows.length} embeddings completados`,
    json: { completed: n, total: rows.length },
  };
}
