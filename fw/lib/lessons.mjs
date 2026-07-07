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
  const info = db.prepare(`INSERT INTO lessons (ts,kind,text,source,floor,embedding) VALUES (?,?,?,?,?,?)`)
    .run(now(), k, text, source ?? 'manual', floor, emb ? toBlob(emb) : null);
  const embedded = emb !== null;
  return {
    exitCode: embedded ? 0 : 2,
    human: `lección guardada (${k}${embedded ? `, embedding ${params.embed.dims}d` : ', SIN embedding — correr fw embed-pending'})`,
    json: { id: Number(info.lastInsertRowid), kind: k, embedded },
  };
}

export async function lessonsSearch(db, params, { query, k, noBoost = false }) {
  const topK = k ?? params.lessons.search_top_k;
  const q = await embed(query, params);
  let results;
  let degraded = false;
  if (q) {
    results = db.prepare(`SELECT id,kind,text,floor,weight,embedding FROM lessons`).all()
      .map((r) => ({
        ...r,
        score: r.embedding ? cosine(q, fromBlob(r.embedding)) * Math.max(r.weight, r.floor) : 0,
      }))
      .filter((r) => r.score > params.lessons.search_min_score)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);
  } else {
    degraded = true;
    const like = `%${query.split(/\s+/)[0]}%`;
    results = db.prepare(`SELECT id,kind,text FROM lessons WHERE text LIKE ? LIMIT ?`).all(like, topK)
      .map((r) => ({ ...r, score: null }));
  }
  if (results.length && !noBoost) {
    const ids = results.map((r) => r.id);
    db.prepare(`UPDATE lessons SET last_used=?, weight=MIN(weight+${params.lessons.use_boost},${params.lessons.weight_max}) WHERE id IN (${ids.join(',')})`).run(now());
  }
  const human = results.length
    ? results.map((r) => `[${r.kind}${r.score != null ? ' ' + r.score.toFixed(3) : ''}] ${r.text}`).join('\n')
    : '(sin lecciones relevantes)';
  return {
    exitCode: degraded ? 2 : 0,
    human,
    json: { results: results.map(({ embedding, ...r }) => r) },
  };
}

export async function embedPending(db, params) {
  const rows = db.prepare(`SELECT id,text FROM lessons WHERE embedding IS NULL`).all();
  let n = 0;
  for (const row of rows) {
    const e = await embed(row.text, params);
    if (e) { db.prepare(`UPDATE lessons SET embedding=? WHERE id=?`).run(toBlob(e), row.id); n++; }
  }
  const degraded = rows.length > 0 && n < rows.length;
  return {
    exitCode: degraded ? 2 : 0,
    human: `${n}/${rows.length} embeddings completados`,
    json: { completed: n, total: rows.length },
  };
}
