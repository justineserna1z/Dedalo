import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embed, toBlob, fromBlob, cosine } from '../lib/embed.mjs';
import { loadParams } from '../lib/db.mjs';
import { makeTmpRoot, cleanupRoot } from '../test-utils/helpers.mjs';

test('embed: camino feliz — Ollama real devuelve vector normalizado de params.embed.dims', async () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    const v = await embed('hola mundo', params);
    if (v === null) {
      // Ollama no disponible en esta máquina de CI: degradación válida, no falla el test.
      return;
    }
    assert.equal(v.length, params.embed.dims);
    const norm = Math.hypot(...v);
    assert.ok(Math.abs(norm - 1) < 1e-4);
  } finally {
    cleanupRoot(root);
  }
});

test('embed: degradación — Ollama inalcanzable devuelve null', async () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    params.embed = { ...params.embed, ollama_url: 'http://127.0.0.1:1', timeout_ms: 500 };
    const v = await embed('texto', params);
    assert.equal(v, null);
  } finally {
    cleanupRoot(root);
  }
});

test('toBlob/fromBlob roundtrip + cosine de un vector consigo mismo es 1', () => {
  const v = Float32Array.from([0.6, 0.8]);
  const blob = toBlob(v);
  const back = fromBlob(blob);
  assert.ok(Math.abs(cosine(v, back) - 1) < 1e-6);
});

// AUDIT-01 F1.3 / H-6: dimensiones desalineadas devolvían NaN, y `NaN > min` es
// `false`, así que la búsqueda descartaba TODA la memoria con exit 0.
test('cosine: dimensiones distintas devuelve null, nunca NaN', () => {
  const a = new Float32Array(256).fill(1 / 16);
  const b = new Float32Array(128).fill(1 / Math.sqrt(128));
  const r = cosine(a, b);
  assert.equal(r, null);
  assert.ok(!Number.isNaN(r), 'null es distinguible; NaN se propaga en silencio');
});

test('cosine: argumento ausente devuelve null', () => {
  assert.equal(cosine(null, Float32Array.from([1])), null);
  assert.equal(cosine(Float32Array.from([1]), undefined), null);
});
