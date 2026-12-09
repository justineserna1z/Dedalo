import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { loadParams, openDb } from '../lib/db.mjs';
import { toBlob } from '../lib/embed.mjs';
import { lessonAdd, lessonsSearch, embedPending, ftsTerms, ftsMatchExpr } from '../lib/lessons.mjs';
import { makeTmpRoot, cleanupRoot } from '../test-utils/helpers.mjs';

/**
 * Ollama simulado. Los tests de "camino feliz" NO pueden depender de que la
 * máquina tenga Ollama corriendo: eso es precisamente lo que volvía inútil el
 * assert `exitCode === 0 || exitCode === 2` (H-5). El stub hace que el camino
 * con embeddings sea determinista también en CI, que corre sin Ollama.
 */
function startFakeOllama({ dims = 768 } = {}) {
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const { input } = JSON.parse(body || '{}');
      // Vector determinista derivado del texto: textos iguales → vector igual.
      const h = createHash('sha256').update(String(input)).digest();
      const v = Array.from({ length: dims }, (_, i) => (h[i % h.length] - 127.5) / 127.5);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ embeddings: [v] }));
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

function setup(root, { offline, ollamaUrl } = {}) {
  const params = loadParams(root);
  params.dataDir = join(root, 'data');
  if (offline) params.embed = { ...params.embed, ollama_url: 'http://127.0.0.1:1', timeout_ms: 500 };
  if (ollamaUrl) params.embed = { ...params.embed, ollama_url: ollamaUrl, timeout_ms: 5000 };
  return { params, db: openDb(params) };
}

// ---------------------------------------------------------------- lessonAdd

// H-5 / F1.2: el test original asertaba `exitCode === 0 || exitCode === 2`,
// que pasa se haya generado el embedding o no. Partido en dos, con Ollama
// forzado on (stub) y off, cada uno con su assert exacto.
test('lessonAdd: con Ollama disponible — exitCode 0, embedding y procedencia guardados', async () => {
  const root = makeTmpRoot();
  const ollama = await startFakeOllama();
  try {
    const { params, db } = setup(root, { ollamaUrl: ollama.url });
    const result = await lessonAdd(db, params, { text: 'nunca hardcodear secretos', kind: 'constraint', source: 'manual' });

    assert.equal(result.exitCode, 0);
    assert.equal(result.json.embedded, true);
    assert.equal(result.json.kind, 'constraint');

    const row = db.prepare('SELECT * FROM lessons WHERE id=?').get(result.json.id);
    assert.equal(row.floor, params.lessons.floor_constraint);
    assert.notEqual(row.embedding, null);
    assert.equal(row.embedding.length, params.embed.dims * 4, 'BLOB de dims float32');
    // F1.3: sin procedencia no hay forma de detectar un cambio de modelo/dims.
    assert.equal(row.embed_model, params.embed.model);
    assert.equal(row.embed_dims, params.embed.dims);
    db.close();
  } finally {
    await ollama.close();
    cleanupRoot(root);
  }
});

test('lessonAdd: sin Ollama — exitCode 2, sin embedding y sin procedencia', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root, { offline: true });
    const result = await lessonAdd(db, params, { text: 'nunca hardcodear secretos', kind: 'constraint', source: 'manual' });

    assert.equal(result.exitCode, 2);
    assert.equal(result.json.embedded, false);
    assert.equal(result.json.kind, 'constraint');

    const row = db.prepare('SELECT * FROM lessons WHERE id=?').get(result.json.id);
    assert.equal(row.floor, params.lessons.floor_constraint);
    assert.equal(row.embedding, null);
    assert.equal(row.embed_model, null);
    assert.equal(row.embed_dims, null);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessonAdd: uso inválido — texto vacío devuelve exitCode 1', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root);
    const result = await lessonAdd(db, params, { text: '' });
    assert.equal(result.exitCode, 1);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessonAdd + embedPending: degradación sin Ollama — guarda sin embedding, exitCode 2', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root, { offline: true });
    const added = await lessonAdd(db, params, { text: 'lección sin red', kind: 'pattern' });
    assert.equal(added.exitCode, 2);
    assert.equal(added.json.embedded, false);

    const pending = await embedPending(db, params);
    assert.equal(pending.exitCode, 2);
    assert.equal(pending.json.completed, 0);
    assert.equal(pending.json.total, 1);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('embedPending: con Ollama — completa y registra modelo/dims', async () => {
  const root = makeTmpRoot();
  const ollama = await startFakeOllama();
  try {
    const { params, db } = setup(root, { offline: true });
    await lessonAdd(db, params, { text: 'lección sin red', kind: 'pattern' });

    params.embed = { ...params.embed, ollama_url: ollama.url, timeout_ms: 5000 };
    const pending = await embedPending(db, params);
    assert.equal(pending.exitCode, 0);
    assert.equal(pending.json.completed, 1);

    const row = db.prepare('SELECT * FROM lessons').get();
    assert.equal(row.embed_model, params.embed.model);
    assert.equal(row.embed_dims, params.embed.dims);
    db.close();
  } finally {
    await ollama.close();
    cleanupRoot(root);
  }
});

// ------------------------------------------------- búsqueda degradada (FTS5)

const CORPUS = [
  { kind: 'constraint', text: 'PowerShell 5.1 corrompe tildes al parsear .ps1 en UTF-8 sin BOM' },
  { kind: 'pattern', text: 'Usar rutas absolutas en scripts de Windows' },
  { kind: 'pattern', text: 'Los tests corren con node --test desde la raíz del repo' },
  { kind: 'preference', text: 'La codificación del terminal en español debe ser UTF-8' },
];

async function seedOffline(root) {
  const { params, db } = setup(root, { offline: true });
  for (const l of CORPUS) await lessonAdd(db, params, l);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM lessons').get().n, CORPUS.length);
  return { params, db };
}

// H-2: el único test de búsqueda degradada corría con la DB VACÍA y asertaba
// `results == []`. La rama degradada nunca se ejecutaba con datos — por eso
// sobrevivió que el "fallback FTS5" fuera en realidad un LIKE de la PRIMERA
// palabra de la consulta. Estos tests corren con 4 lecciones cargadas.
test('lessonsSearch degradado: recupera la lección aunque la primera palabra no matchee (H-2)', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = await seedOffline(root);
    // "problema" no aparece en ninguna lección. Con LIKE '%problema%' esto
    // devolvía [] — el bug exacto que cierra F2.1.
    const result = await lessonsSearch(db, params, { query: 'problema con tildes en powershell' });

    assert.equal(result.exitCode, 2, 'búsqueda sin embeddings sigue siendo degradada');
    assert.ok(result.json.results.length > 0, 'debe devolver resultados');
    assert.match(result.json.results[0].text, /PowerShell 5\.1 corrompe tildes/);
    assert.equal(result.json.results[0].kind, 'constraint');
    assert.ok(result.json.results[0].score > 0, 'bm25 invertido y ponderado es positivo');
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessonsSearch degradado: matchea por término interior, no por prefijo de la consulta', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = await seedOffline(root);
    const result = await lessonsSearch(db, params, { query: 'rutas windows' });
    const textos = result.json.results.map((r) => r.text);
    assert.ok(textos.some((t) => /rutas absolutas en scripts de Windows/.test(t)));
    assert.ok(!textos.some((t) => /codificación del terminal/.test(t)), 'no debe traer lo que no matchea');
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessonsSearch degradado: tokenizador insensible a acentos (remove_diacritics 2)', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = await seedOffline(root);
    // Consulta SIN tildes contra texto CON tildes.
    const result = await lessonsSearch(db, params, { query: 'codificacion espanol' });
    assert.ok(result.json.results.length > 0);
    assert.match(result.json.results[0].text, /La codificación del terminal en español/);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessonsSearch degradado: consulta sin ningún término coincidente → vacío, exitCode 2', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = await seedOffline(root);
    const result = await lessonsSearch(db, params, { query: 'kubernetes helm chart' });
    assert.deepEqual(result.json.results, []);
    assert.equal(result.exitCode, 2);
    assert.equal(result.human, '(sin lecciones relevantes)');
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessonsSearch degradado: consulta solo de puntuación no rompe la sintaxis FTS5', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = await seedOffline(root);
    const result = await lessonsSearch(db, params, { query: '--- "" ***' });
    assert.deepEqual(result.json.results, []);
    assert.equal(result.exitCode, 2);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessonsSearch degradado: respeta topK y aplica el boost de uso', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = await seedOffline(root);
    const before = db.prepare('SELECT weight FROM lessons WHERE id=1').get().weight;
    const result = await lessonsSearch(db, params, { query: 'tildes powershell', k: 1 });
    assert.equal(result.json.results.length, 1);
    const after = db.prepare('SELECT weight, last_used FROM lessons WHERE id=1').get();
    assert.ok(after.weight > before, 'la lección devuelta recibe use_boost');
    assert.notEqual(after.last_used, null);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessonsSearch degradado: la ponderación por weight/floor participa del orden', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root, { offline: true });
    await lessonAdd(db, params, { kind: 'pattern', text: 'despliegue idempotente' });
    await lessonAdd(db, params, { kind: 'constraint', text: 'despliegue idempotente' });
    // Mismo texto → mismo bm25; el desempate sale de MAX(weight, floor).
    db.prepare('UPDATE lessons SET weight=1.8 WHERE kind=?').run('constraint');
    const result = await lessonsSearch(db, params, { query: 'despliegue', noBoost: true });
    assert.equal(result.json.results.length, 2);
    assert.equal(result.json.results[0].kind, 'constraint');
    assert.ok(result.json.results[0].score > result.json.results[1].score);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessonsSearch: DB vacía — sin resultados, exitCode no fatal', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root, { offline: true });
    const result = await lessonsSearch(db, params, { query: 'algo que no existe' });
    assert.deepEqual(result.json.results, []);
    assert.equal(result.exitCode, 2);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

// ------------------------------------------------ sincronización del índice

test('lessons_fts: DELETE sobre lessons saca la fila del índice (dedup de sleep)', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = await seedOffline(root);
    const antes = await lessonsSearch(db, params, { query: 'powershell', noBoost: true });
    assert.equal(antes.json.results.length, 1);

    db.prepare('DELETE FROM lessons WHERE id=?').run(antes.json.results[0].id);
    const despues = await lessonsSearch(db, params, { query: 'powershell', noBoost: true });
    assert.deepEqual(despues.json.results, []);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessons_fts: UPDATE del texto reindexa (el término viejo deja de matchear)', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = await seedOffline(root);
    db.prepare('UPDATE lessons SET text=? WHERE id=?').run('Ahora habla de contenedores', 1);

    const viejo = await lessonsSearch(db, params, { query: 'powershell', noBoost: true });
    assert.deepEqual(viejo.json.results, []);
    const nuevo = await lessonsSearch(db, params, { query: 'contenedores', noBoost: true });
    assert.equal(nuevo.json.results.length, 1);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('lessons_fts: openDb sobre una DB preexistente puebla el índice de lecciones ya guardadas', async () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    params.dataDir = join(root, 'data');
    params.embed = { ...params.embed, ollama_url: 'http://127.0.0.1:1', timeout_ms: 500 };

    // Simula una DB anterior a F2.1: tabla lessons con datos y sin índice FTS.
    let db = openDb(params);
    for (const l of CORPUS) await lessonAdd(db, params, l);
    db.exec('DROP TRIGGER lessons_fts_ai; DROP TRIGGER lessons_fts_ad; DROP TRIGGER lessons_fts_au; DROP TABLE lessons_fts;');
    db.close();

    db = openDb(params);
    const result = await lessonsSearch(db, params, { query: 'tildes powershell', noBoost: true });
    assert.ok(result.json.results.length > 0, 'openDb debe reconstruir el índice, no dejarlo vacío');
    assert.match(result.json.results[0].text, /PowerShell 5\.1/);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

// ------------------------------------- F1.3: embeddings incompatibles (H-6)

test('lessonsSearch: embeddings de otras dimensiones se cuentan y devuelven exitCode 2', async () => {
  const root = makeTmpRoot();
  const ollama = await startFakeOllama();
  try {
    const { params, db } = setup(root, { ollamaUrl: ollama.url });
    // Lección embebida con otro modelo/dims (p. ej. tras cambiar FW_EMBED_DIMS).
    const otro = new Float32Array(128).fill(1 / Math.sqrt(128));
    db.prepare('INSERT INTO lessons (ts,kind,text,source,floor,embedding,embed_model,embed_dims) VALUES (?,?,?,?,?,?,?,?)')
      .run(new Date().toISOString(), 'constraint', 'lección de otra era', 'manual', 0.45, toBlob(otro), 'modelo-viejo', 128);

    const result = await lessonsSearch(db, params, { query: 'lección' });

    assert.equal(result.exitCode, 2, 'descartar toda la memoria NO puede ser exit 0');
    assert.deepEqual(result.json.results, []);
    assert.equal(result.json.incompatible, 1);
    assert.deepEqual(result.json.incompatible_detail, [{ origen: 'modelo-viejo/128d', n: 1 }]);
    assert.match(result.human, /descartada\(s\) por embedding incompatible/);
    assert.match(result.human, /modelo-viejo\/128d/);
    db.close();
  } finally {
    await ollama.close();
    cleanupRoot(root);
  }
});

test('lessonsSearch: convivencia — devuelve las compatibles y avisa por las que no', async () => {
  const root = makeTmpRoot();
  const ollama = await startFakeOllama();
  try {
    const { params, db } = setup(root, { ollamaUrl: ollama.url });
    params.lessons = { ...params.lessons, search_min_score: -1 }; // el stub no es semántico
    await lessonAdd(db, params, { kind: 'pattern', text: 'lección compatible' });
    const otro = new Float32Array(64).fill(1 / 8);
    db.prepare('INSERT INTO lessons (ts,kind,text,source,floor,embedding,embed_model,embed_dims) VALUES (?,?,?,?,?,?,?,?)')
      .run(new Date().toISOString(), 'constraint', 'lección incompatible', 'manual', 0.45, toBlob(otro), 'modelo-viejo', 64);

    const result = await lessonsSearch(db, params, { query: 'lección', noBoost: true });
    assert.equal(result.exitCode, 2);
    assert.equal(result.json.results.length, 1);
    assert.equal(result.json.results[0].text, 'lección compatible');
    assert.equal(result.json.incompatible, 1);
    db.close();
  } finally {
    await ollama.close();
    cleanupRoot(root);
  }
});

// --------------------------------------------------------- tokenización FTS

test('ftsTerms / ftsMatchExpr: tokeniza como unicode61 y no puede producir sintaxis inválida', () => {
  assert.deepEqual(ftsTerms('problema con tildes en powershell'), ['problema', 'con', 'tildes', 'en', 'powershell']);
  assert.deepEqual(ftsTerms('PowerShell 5.1 .ps1'), ['PowerShell', '5', '1', 'ps1']);
  assert.deepEqual(ftsTerms('acentuación y eñes'), ['acentuación', 'y', 'eñes']);
  assert.deepEqual(ftsTerms('--- *** ""'), []);
  assert.equal(ftsMatchExpr('tildes powershell'), '"tildes" OR "powershell"');
  assert.equal(ftsMatchExpr('---'), null);
  assert.equal(ftsMatchExpr(''), null);
});
