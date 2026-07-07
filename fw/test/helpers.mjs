// fw/test/helpers.mjs — utilidades compartidas para tests con DB temporal.
// Spec: docs/SPEC_CLI_CONTRACT.md §6 — jamás tocar la DB real.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadParams, openDb } from '../lib/db.mjs';

export function makeTmpRoot() {
  return mkdtempSync(join(tmpdir(), 'fw-test-'));
}

export function cleanupRoot(root) {
  rmSync(root, { recursive: true, force: true });
}

// params con dataDir forzado a un tmpdir propio (no depende de FW_DATA_DIR global)
export function makeTestParams(root, overrides = {}) {
  const params = loadParams(root);
  params.dataDir = join(root, 'data');
  return { ...params, ...overrides };
}

export function makeTestDb(params) {
  return openDb(params);
}
