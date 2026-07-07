#!/usr/bin/env node
// fw — capa de datos de aprendizaje del Framework.
// Cero dependencias: node:sqlite (Node >= 22.5) + Ollama local para embeddings.
// Fuente de verdad = markdown en git; esta DB es derivada y reconstruible.
// Spec: docs/SPEC_DATA_LAYER.md
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const OLLAMA = process.env.FW_OLLAMA_URL ?? 'http://localhost:11434';
const EMBED_MODEL = process.env.FW_EMBED_MODEL ?? 'embeddinggemma';
const DIMS = Number(process.env.FW_EMBED_DIMS ?? 256); // MRL: truncar 768→256 y renormalizar

function openDb(root = process.cwd()) {
  const dir = join(root, '.framework');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, 'fw.db'));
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

async function embed(text) {
  try {
    const r = await fetch(`${OLLAMA}/api/embed`, {
      method: 'POST',
      body: JSON.stringify({ model: EMBED_MODEL, input: text }),
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) return null;
    const full = (await r.json()).embeddings?.[0];
    if (!full) return null;
    // MRL: truncar y renormalizar
    const v = full.slice(0, DIMS);
    const norm = Math.hypot(...v);
    return Float32Array.from(v, (x) => x / norm);
  } catch {
    return null; // degradación elegante → FTS/LIKE
  }
}

const toBlob = (f32) => Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength);
const fromBlob = (buf) => new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
const cosine = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const now = () => new Date().toISOString();

function parseArgs(argv) {
  const flags = {}; const pos = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) flags[argv[i].slice(2)] = argv[i + 1] ?? true, i++;
    else pos.push(argv[i]);
  }
  return { flags, pos };
}

const [cmd, ...rest] = process.argv.slice(2);
const { flags, pos } = parseArgs(rest);
const db = openDb(flags.root);

switch (cmd) {
  case 'init': {
    console.log('fw.db inicializada en .framework/');
    break;
  }
  case 'lesson-add': {
    const text = pos.join(' ');
    if (!text) { console.error('uso: fw lesson-add [--kind constraint|incident|pattern|preference] "texto"'); process.exit(1); }
    const kind = flags.kind ?? 'pattern';
    const floor = kind === 'constraint' ? 0.45 : 0.1;
    const emb = await embed(text);
    db.prepare(`INSERT INTO lessons (ts,kind,text,source,floor,embedding) VALUES (?,?,?,?,?,?)`)
      .run(now(), kind, text, flags.source ?? 'manual', floor, emb ? toBlob(emb) : null);
    console.log(`lección guardada (${kind}${emb ? `, embedding ${DIMS}d` : ', SIN embedding — correr fw embed-pending'})`);
    break;
  }
  case 'lessons-search': {
    const query = pos.join(' ');
    const k = Number(flags.k ?? 5);
    const q = await embed(query);
    let results;
    if (q) {
      results = db.prepare(`SELECT id,kind,text,floor,weight,embedding FROM lessons`).all()
        .map((r) => ({
          ...r,
          score: r.embedding ? cosine(q, fromBlob(r.embedding)) * Math.max(r.weight, r.floor) : 0,
        }))
        .filter((r) => r.score > 0.15)
        .sort((a, b) => b.score - a.score)
        .slice(0, k);
    } else {
      // fallback keyword
      const like = `%${query.split(/\s+/)[0]}%`;
      results = db.prepare(`SELECT id,kind,text FROM lessons WHERE text LIKE ? LIMIT ?`).all(like, k)
        .map((r) => ({ ...r, score: null }));
    }
    if (!results.length) { console.log('(sin lecciones relevantes)'); break; }
    const ids = results.map((r) => r.id);
    db.prepare(`UPDATE lessons SET last_used=?, weight=MIN(weight+0.05,2.0) WHERE id IN (${ids.join(',')})`).run(now());
    for (const r of results) console.log(`[${r.kind}${r.score != null ? ' ' + r.score.toFixed(3) : ''}] ${r.text}`);
    break;
  }
  case 'embed-pending': {
    const rows = db.prepare(`SELECT id,text FROM lessons WHERE embedding IS NULL`).all();
    let n = 0;
    for (const row of rows) {
      const e = await embed(row.text);
      if (e) { db.prepare(`UPDATE lessons SET embedding=? WHERE id=?`).run(toBlob(e), row.id); n++; }
    }
    console.log(`${n}/${rows.length} embeddings completados`);
    break;
  }
  case 'task-close': {
    db.prepare(`INSERT INTO tasks (ts,task,tipo,clase,tier_score,ejecutor,modelo,resultado,intentos,dur_min,est_min,archivos)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(now(), flags.task ?? null, flags.tipo ?? null, flags.clase ?? null,
        flags['tier-score'] ? Number(flags['tier-score']) : null,
        flags.ejecutor ?? null, flags.modelo ?? null, flags.resultado ?? 'aprobado',
        Number(flags.intentos ?? 1), flags.dur ? Number(flags.dur) : null,
        flags.est ? Number(flags.est) : null, flags.archivos ?? null);
    console.log('telemetría registrada');
    break;
  }
  case 'review-add': {
    db.prepare(`INSERT INTO reviews (ts,task_id,severidad,categoria,detalle) VALUES (?,?,?,?,?)`)
      .run(now(), flags.task ? Number(flags.task) : null, flags.severidad ?? 'media',
        flags.categoria ?? null, pos.join(' ') || null);
    console.log('review registrada');
    break;
  }
  case 'status': {
    const t = db.prepare(`SELECT modelo,tipo,COUNT(*) n,
        SUM(resultado='aprobado') ok, AVG(dur_min/NULLIF(est_min,0)) desvio
        FROM tasks GROUP BY modelo,tipo`).all();
    const l = db.prepare(`SELECT kind,COUNT(*) n, SUM(embedding IS NOT NULL) emb FROM lessons GROUP BY kind`).all();
    console.log('— tasas por (modelo × tipo):');
    for (const r of t) console.log(`  ${r.modelo ?? '?'} × ${r.tipo ?? '?'}: ${r.ok}/${r.n} aprobadas, desvío ×${r.desvio?.toFixed(2) ?? '—'}`);
    console.log('— lecciones:');
    for (const r of l) console.log(`  ${r.kind}: ${r.n} (${r.emb} con embedding)`);
    break;
  }
  default:
    console.log(`fw — capa de datos del Framework
uso:
  fw init
  fw lesson-add [--kind constraint|incident|pattern|preference] [--source X] "texto"
  fw lessons-search [--k 5] "descripción de la tarea"
  fw embed-pending
  fw task-close --task T1.2 --tipo feature --clase critica --modelo sonnet --resultado aprobado --dur 38 --est 45 [--archivos "a.ts,b.ts"]
  fw review-add --task 3 --severidad critica --categoria tenant-leak "detalle"
  fw status
env: FW_OLLAMA_URL, FW_EMBED_MODEL (embeddinggemma), FW_EMBED_DIMS (256)`);
}
db.close();
