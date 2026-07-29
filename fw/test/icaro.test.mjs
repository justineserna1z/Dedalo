import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { loadParams, openDb } from '../lib/db.mjs';
import { lessonAdd } from '../lib/lessons.mjs';
import {
  icaro,
  needsT2Review,
  buildSystemPrompt,
  buildChatPayload,
  formatAnswer,
} from '../lib/icaro.mjs';
import { makeTmpRoot, cleanupRoot } from '../test-utils/helpers.mjs';

function setup(root) {
  const params = loadParams(root);
  params.dataDir = join(root, 'data');
  return { params, db: openDb(params) };
}

function stubDeps({ content = 'respuesta corta', eval_count = 6, lessons = [], capturePayload = null } = {}) {
  return {
    resolveModelFn: () => Promise.resolve('gemma4:e2b'),
    ensureModelFn: () => Promise.resolve({ ok: true }),
    searchFn: () => Promise.resolve({ json: { results: lessons } }),
    chatFn: (_url, payload) => {
      if (capturePayload) capturePayload.payload = payload;
      return Promise.resolve({ content, eval_count, dur_ms: 120 });
    },
  };
}

test('needsT2Review: extracción multi-campo y dominio crítico', () => {
  assert.equal(needsT2Review('extrae archivo y línea en formato json'), true);
  assert.equal(needsT2Review('esto afecta producción y pagos'), true);
  assert.equal(needsT2Review('¿por qué soft-delete?'), false);
  assert.equal(needsT2Review('clasifica en una palabra: mecanica'), false);
});

test('buildChatPayload: think:false SIEMPRE en el payload', () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    const payload = buildChatPayload('gemma4:e2b', 'system', 'user', params);
    assert.equal(payload.think, false);
    assert.equal(payload.stream, false);
    assert.ok(payload.messages.length >= 2);
  } finally {
    cleanupRoot(root);
  }
});

test('icaro: prefijo [borrador] siempre presente', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root);
    const result = await icaro(root, db, params, { question: '¿por qué soft-delete?' }, stubDeps());
    assert.equal(result.exitCode, 0);
    assert.match(result.human, /^\[borrador\]/);
    assert.equal(result.json.revisar_t2, false);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('icaro: [revisar en T2] en extracción multi-campo y dominio crítico', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root);
    const extract = await icaro(root, db, params,
      { question: 'extrae archivo y línea en formato json del error X' },
      stubDeps(),
    );
    assert.match(extract.human, /\[revisar en T2\]/);

    const critical = await icaro(root, db, params,
      { question: '¿puedo borrar esta tabla en producción?' },
      stubDeps(),
    );
    assert.match(critical.human, /\[revisar en T2\]/);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('icaro: sin [revisar en T2] en pregunta simple', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root);
    const result = await icaro(root, db, params,
      { question: '¿por qué SERIALIZABLE en inventario?' },
      stubDeps(),
    );
    assert.doesNotMatch(result.human, /\[revisar en T2\]/);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('icaro: lecciones inyectadas en system cuando search devuelve resultados', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root);
    let captured = null;
    const lessons = [{ id: 1, kind: 'constraint', text: 'SSE en Coolify requiere buffering off', score: 0.7 }];
    const result = await icaro(root, db, params,
      { question: 'streaming de chat' },
      {
        ...stubDeps({ lessons }),
        chatFn: (_url, payload) => {
          captured = payload;
          return Promise.resolve({ content: 'por SSE', eval_count: 5, dur_ms: 100 });
        },
      },
    );
    assert.equal(result.exitCode, 0);
    assert.equal(result.json.lessons_used.length, 1);
    assert.match(captured.messages[0].content, /LECCIONES DEL PROYECTO/);
    assert.match(captured.messages[0].content, /SSE en Coolify/);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('icaro: sección de lecciones omitida cuando no hay resultados', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root);
    let captured = null;
    await icaro(root, db, params,
      { question: 'algo sin contexto' },
      {
        ...stubDeps({ lessons: [] }),
        chatFn: (_url, payload) => {
          captured = payload;
          return Promise.resolve({ content: 'no sé', eval_count: 3, dur_ms: 80 });
        },
      },
    );
    assert.doesNotMatch(captured.messages[0].content, /LECCIONES DEL PROYECTO/);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('icaro: degradación sin Ollama → exit 2 con mensaje claro', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root);
    const result = await icaro(root, db, params,
      { question: 'hola' },
      { ensureModelFn: () => Promise.resolve({ ok: false, reason: 'no_ollama' }) },
    );
    assert.equal(result.exitCode, 2);
    assert.match(result.human, /Ollama/);
    assert.match(result.human, /ollama serve/);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('icaro: búsqueda interna no aplica boost (weight intacto)', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root);
    params.embed = { ...params.embed, ollama_url: 'http://127.0.0.1:1', timeout_ms: 500 };

    const added = await lessonAdd(db, params, {
      text: 'constraint de prueba para boost icaro',
      kind: 'constraint',
      source: 'test',
    });
    const before = db.prepare('SELECT weight FROM lessons WHERE id=?').get(added.json.id);
    assert.equal(before.weight, 1);

    await icaro(root, db, params, { question: 'constraint de prueba' }, {
      resolveModelFn: () => Promise.resolve('gemma4:e2b'),
      ensureModelFn: () => Promise.resolve({ ok: true }),
      chatFn: () => Promise.resolve({ content: 'ok', eval_count: 3, dur_ms: 50 }),
    });
    const after = db.prepare('SELECT weight FROM lessons WHERE id=?').get(added.json.id);
    assert.equal(after.weight, before.weight, 'noBoost debe evitar incremento de weight');
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('icaro: registra telemetría icaro-query', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root);
    await icaro(root, db, params, { question: 'test telemetría' }, stubDeps());
    const row = db.prepare(`SELECT task,tipo,clase,ejecutor,modelo,resultado FROM tasks WHERE task='icaro-query'`).get();
    assert.equal(row.tipo, 'advisor');
    assert.equal(row.clase, 'mecanica');
    assert.equal(row.ejecutor, 'icaro');
    assert.equal(row.modelo, 'icaro-e2b');
    assert.equal(row.resultado, 'aprobado');
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('icaro: uso inválido sin pregunta', async () => {
  const root = makeTmpRoot();
  try {
    const { params, db } = setup(root);
    const result = await icaro(root, db, params, { question: '' });
    assert.equal(result.exitCode, 1);
    db.close();
  } finally {
    cleanupRoot(root);
  }
});

test('buildSystemPrompt: incluye límite de tokens', () => {
  const params = loadParams(makeTmpRoot());
  const prompt = buildSystemPrompt(params, []);
  assert.match(prompt, /200/);
});

test('formatAnswer: compone prefijos correctamente', () => {
  const params = loadParams(makeTmpRoot());
  const plain = formatAnswer('hola', params, false);
  assert.equal(plain, '[borrador] hola');
  const reviewed = formatAnswer('hola', params, true);
  assert.equal(reviewed, '[borrador] [revisar en T2] hola');
});
