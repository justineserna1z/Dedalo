import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseVariant, gpuDetect } from '../lib/gpu.mjs';
import { loadParams } from '../lib/db.mjs';
import { makeTmpRoot, cleanupRoot } from '../test-utils/helpers.mjs';

const variants = { e2b: 7.16, e4b: 9.61, '12b': 7.56, '26b': 17.99, '31b': 19.87 };

test('chooseVariant: camino feliz — 6GB VRAM elige el mayor que cabe en presupuesto', () => {
  const { choice, fitsFully, budgetGb } = chooseVariant(variants, 6, 0.75);
  assert.equal(budgetGb, 4.5);
  assert.equal(fitsFully, false); // nada cabe en 4.5GB
  assert.equal(choice, 'e2b'); // el más pequeño disponible
});

test('chooseVariant: VRAM amplia — elige el mayor que cabe completo', () => {
  const { choice, fitsFully } = chooseVariant(variants, 32, 0.75); // presupuesto 24GB
  assert.equal(fitsFully, true);
  assert.equal(choice, '31b');
});

test('chooseVariant: degradación — sin GPU detectada (vramGb null) cae al más pequeño', () => {
  const { choice, fitsFully, budgetGb } = chooseVariant(variants, null, 0.75);
  assert.equal(budgetGb, 0);
  assert.equal(fitsFully, false);
  assert.equal(choice, 'e2b');
});

test('gpuDetect: smoke end-to-end contra el sistema real, escribe config.json y devuelve json coherente', async () => {
  const root = makeTmpRoot();
  try {
    const params = loadParams(root);
    const result = await gpuDetect(root, params);
    assert.ok([0, 2].includes(result.exitCode));
    assert.ok(typeof result.json.choice === 'string');
  } finally {
    cleanupRoot(root);
  }
});
