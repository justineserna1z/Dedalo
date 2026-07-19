import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  bytesToGb,
  extractGemma4Sizes,
  proposeVariantUpdate,
  providersRefresh,
  findVariantsKey,
} from '../lib/providers.mjs';

test('bytesToGb / extractGemma4Sizes', () => {
  assert.equal(bytesToGb(1024 ** 3), 1);
  const measured = extractGemma4Sizes({
    models: [
      { name: 'gemma4:e2b', size: 7.16 * 1024 ** 3 },
      { name: 'embeddinggemma:latest', size: 1e9 },
      { name: 'gemma4:e4b', size: 9.61 * 1024 ** 3 },
    ],
  });
  assert.equal(measured.e2b, 7.16);
  assert.equal(measured.e4b, 9.61);
  assert.equal(measured.latest, undefined);
});

test('proposeVariantUpdate: update + add', () => {
  const { next, changes } = proposeVariantUpdate({ e2b: 7.16, e4b: 9.61 }, { e2b: 6.67, '12b': 7.5 });
  assert.equal(next.e2b, 6.67);
  assert.equal(next.e4b, 9.61);
  assert.equal(next['12b'], 7.5);
  assert.equal(changes.length, 2);
});

test('providersRefresh dry-run: no escribe; precios intactos', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fw-prov-'));
  const path = join(dir, 'models.json');
  const registry = {
    _updated: '2026-07-07',
    prices_per_M_usd: { 'glm-5.2': { in: 1.4, out: 4.4 } },
    providers: {
      ollama_local: {
        'chat_variants_gb_verificado_2026-07-07': { e2b: 7.16, e4b: 9.61 },
      },
    },
  };
  writeFileSync(path, JSON.stringify(registry, null, 2));
  try {
    const result = await providersRefresh(
      { embed: { ollama_url: 'http://localhost:11434' } },
      {
        apply: false,
        modelsPath: path,
        fetchTags: async () => ({
          models: [{ name: 'gemma4:e2b', size: 6.67 * 1024 ** 3 }],
        }),
      },
    );
    assert.equal(result.exitCode, 0);
    assert.equal(result.json.applied, false);
    assert.equal(result.json.prices_touched, false);
    assert.ok(result.json.changes.some((c) => c.tag === 'e2b'));
    const after = JSON.parse(readFileSync(path, 'utf8'));
    assert.equal(after.providers.ollama_local['chat_variants_gb_verificado_2026-07-07'].e2b, 7.16);
    assert.deepEqual(after.prices_per_M_usd, registry.prices_per_M_usd);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('providersRefresh --apply escribe variants; no toca prices', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fw-prov-'));
  const path = join(dir, 'models.json');
  writeFileSync(path, JSON.stringify({
    _updated: '2026-07-07',
    prices_per_M_usd: { 'glm-5.2': { in: 1.4, out: 4.4 } },
    providers: {
      ollama_local: {
        'chat_variants_gb_verificado_2026-07-07': { e2b: 7.16 },
      },
    },
  }, null, 2));
  try {
    const result = await providersRefresh(
      { embed: { ollama_url: 'http://x' } },
      {
        apply: true,
        modelsPath: path,
        fetchTags: async () => ({
          models: [{ name: 'gemma4:e2b', size: 6.67 * 1024 ** 3 }],
        }),
      },
    );
    assert.equal(result.exitCode, 0);
    assert.equal(result.json.applied, true);
    const after = JSON.parse(readFileSync(path, 'utf8'));
    assert.equal(after.prices_per_M_usd['glm-5.2'].in, 1.4);
    const key = findVariantsKey(after.providers.ollama_local);
    assert.ok(key.startsWith('chat_variants_gb_verificado_'));
    assert.equal(after.providers.ollama_local[key].e2b, 6.67);
    assert.equal(after.providers.ollama_local['chat_variants_gb_verificado_2026-07-07'], undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('providersRefresh: Ollama caído → exit 2', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fw-prov-'));
  const path = join(dir, 'models.json');
  writeFileSync(path, JSON.stringify({
    providers: { ollama_local: { 'chat_variants_gb_verificado_2026-07-07': { e2b: 7.16 } } },
  }));
  try {
    const result = await providersRefresh(
      { embed: { ollama_url: 'http://127.0.0.1:9' } },
      {
        modelsPath: path,
        fetchTags: async () => { throw new Error('ECONNREFUSED'); },
      },
    );
    assert.equal(result.exitCode, 2);
    assert.equal(result.json.code, 'ollama_unavailable');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
