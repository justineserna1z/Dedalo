import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { readConfig, writeConfig } from '../lib/db.mjs';
import {
  parseTtl,
  prodUnlock,
  prodStatus,
  prodLock,
  isProdUnlocked,
  getProdLogPath,
} from '../lib/prod.mjs';
import { makeTmpRoot, cleanupRoot } from '../test-utils/helpers.mjs';

function makeParams() {
  return { prod: { default_ttl_minutes: 30 } };
}

test('parseTtl: 30m y 2h', () => {
  assert.equal(parseTtl('30m', 30), 30);
  assert.equal(parseTtl('2h', 30), 120);
  assert.equal(parseTtl(undefined, 30), 30);
});

test('parseTtl: valor inválido lanza error', () => {
  assert.throws(() => parseTtl('abc', 30), /TTL inválido/);
});

test('prodUnlock: --reason obligatorio → exit 1', () => {
  const root = makeTmpRoot();
  try {
    const result = prodUnlock(root, makeParams(), {});
    assert.equal(result.exitCode, 1);
    assert.match(result.json.error, /reason/);
  } finally {
    cleanupRoot(root);
  }
});

test('prodUnlock + prodStatus: ventana activa con TTL parseado', () => {
  const root = makeTmpRoot();
  try {
    const unlocked = prodUnlock(root, makeParams(), { reason: 'hotfix test', ttl: '1h' });
    assert.equal(unlocked.exitCode, 0);
    assert.equal(unlocked.json.ttl_minutes, 60);

    const status = prodStatus(root, {});
    assert.equal(status.exitCode, 0);
    assert.equal(status.json.active, true);
    assert.equal(status.json.reason, 'hotfix test');
    assert.ok(status.json.remaining_min > 0);

    const cfg = readConfig(root);
    assert.ok(cfg.prod_unlock);
    assert.equal(cfg.prod_unlock.reason, 'hotfix test');
  } finally {
    cleanupRoot(root);
  }
});

test('prodStatus: ventana expirada se limpia y marca log', () => {
  const root = makeTmpRoot();
  try {
    prodUnlock(root, makeParams(), { reason: 'expira pronto', ttl: '30m' });
    const cfg = readConfig(root);
    cfg.prod_unlock.expires_at = '2020-01-01T00:00:00.000Z';
    writeConfig(root, cfg);

    const clock = () => new Date('2026-01-01').getTime();
    const status = prodStatus(root, {}, { clock });
    assert.equal(status.json.active, false);
    assert.equal(status.json.expired, true);
    assert.equal(readConfig(root).prod_unlock, undefined);

    const log = readFileSync(getProdLogPath(root), 'utf8');
    assert.match(log, /expirada/);
  } finally {
    cleanupRoot(root);
  }
});

test('prodLock: cierra ventana y anota cerrada manualmente', () => {
  const root = makeTmpRoot();
  try {
    prodUnlock(root, makeParams(), { reason: 'cerrar manual', ttl: '30m' });
    const locked = prodLock(root, {});
    assert.equal(locked.exitCode, 0);
    assert.equal(locked.json.locked, true);
    assert.equal(readConfig(root).prod_unlock, undefined);

    const log = readFileSync(getProdLogPath(root), 'utf8');
    assert.match(log, /cerrada manualmente/);
  } finally {
    cleanupRoot(root);
  }
});

test('isProdUnlocked: true activa, false expirada', () => {
  const root = makeTmpRoot();
  try {
    prodUnlock(root, makeParams(), { reason: 'api check', ttl: '30m' });
    assert.equal(isProdUnlocked(root), true);

    const cfg = readConfig(root);
    cfg.prod_unlock.expires_at = '2020-01-01T00:00:00.000Z';
    writeConfig(root, cfg);
    const clock = () => new Date('2026-01-01').getTime();
    assert.equal(isProdUnlocked(root, { clock }), false);
  } finally {
    cleanupRoot(root);
  }
});

test('PROD_ACCESS_LOG.md: se crea con header si falta', () => {
  const root = makeTmpRoot();
  try {
    const logPath = getProdLogPath(root);
    assert.equal(existsSync(logPath), false);
    prodUnlock(root, makeParams(), { reason: 'log header', ttl: '30m' });
    assert.equal(existsSync(logPath), true);
    const log = readFileSync(logPath, 'utf8');
    assert.match(log, /\| fecha \| motivo \| ttl \| estado \|/);
    assert.match(log, /log header/);
  } finally {
    cleanupRoot(root);
  }
});
