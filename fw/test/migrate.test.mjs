import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  computeProjectSlug,
  normalizeRootPath,
  resolveDataDir,
  getDefaultDataDir,
  openDb,
} from '../lib/db.mjs';
import { migrate } from '../lib/migrate.mjs';
import { makeTmpRoot, cleanupRoot } from '../test-utils/helpers.mjs';

test('computeProjectSlug: mismo root normalizado → mismo slug', () => {
  const a = computeProjectSlug('C:\\Users\\test\\fw');
  const b = computeProjectSlug('c:/users/test/fw');
  assert.equal(a, b);
  assert.match(a, /^fw-[0-9a-f]{8}$/);
});

test('computeProjectSlug: roots distintos → slugs distintos', () => {
  const a = computeProjectSlug('C:\\Users\\test\\fw');
  const b = computeProjectSlug('C:\\Users\\test\\other');
  assert.notEqual(a, b);
});

test('normalizeRootPath: unifica separadores y minúsculas', () => {
  assert.equal(
    normalizeRootPath('C:\\Foo\\Bar'),
    normalizeRootPath('c:/foo/bar'),
  );
});

test('resolveDataDir: precedencia FW_DATA_DIR > config.data_dir > default', () => {
  const root = makeTmpRoot();
  const rootSinConfig = makeTmpRoot();
  const prev = process.env.FW_DATA_DIR;
  try {
    mkdirSync(join(root, '.framework'), { recursive: true });
    const configDir = join(root, 'config-dest');
    writeFileSync(join(root, '.framework', 'config.json'), JSON.stringify({ data_dir: configDir }));

    delete process.env.FW_DATA_DIR;
    assert.equal(resolveDataDir(root, { persistDefault: false }), configDir);
    assert.equal(resolveDataDir(rootSinConfig, { persistDefault: false }), getDefaultDataDir(rootSinConfig));

    const envDir = join(root, 'env-dest');
    process.env.FW_DATA_DIR = envDir;
    assert.equal(resolveDataDir(root), envDir);
  } finally {
    if (prev === undefined) delete process.env.FW_DATA_DIR;
    else process.env.FW_DATA_DIR = prev;
    cleanupRoot(root);
    cleanupRoot(rootSinConfig);
  }
});

test('resolveDataDir: default persiste data_dir en config.json', () => {
  const root = makeTmpRoot();
  const prev = process.env.FW_DATA_DIR;
  try {
    delete process.env.FW_DATA_DIR;
    const dir = resolveDataDir(root, { persistDefault: true });
    assert.equal(dir, getDefaultDataDir(root));
    const cfg = JSON.parse(readFileSync(join(root, '.framework', 'config.json'), 'utf8'));
    assert.equal(cfg.data_dir, dir);
  } finally {
    if (prev === undefined) delete process.env.FW_DATA_DIR;
    else process.env.FW_DATA_DIR = prev;
    cleanupRoot(root);
  }
});

test('migrate: idempotente — segunda corrida devuelve nada que migrar', () => {
  const root = makeTmpRoot();
  const prev = process.env.FW_DATA_DIR;
  try {
    const legacyDir = join(root, '.framework');
    const destDir = join(root, 'migrated-data');
    mkdirSync(legacyDir, { recursive: true });
    process.env.FW_DATA_DIR = destDir;

    const db = openDb({ dataDir: legacyDir });
    db.prepare(`INSERT INTO lessons (ts,kind,text,source,floor) VALUES (?,?,?,?,?)`)
      .run(new Date().toISOString(), 'pattern', 'lección de prueba migrate', 'test', 0.1);
    db.close();

    const r1 = migrate(root);
    assert.equal(r1.exitCode, 0);
    assert.equal(r1.json.migrated, true);
    assert.ok(!existsSync(join(legacyDir, 'fw.db')));
    assert.ok(existsSync(join(destDir, 'fw.db')));

    const r2 = migrate(root);
    assert.equal(r2.exitCode, 0);
    assert.equal(r2.json.migrated, false);
    assert.match(r2.human, /nada que migrar/);
  } finally {
    if (prev === undefined) delete process.env.FW_DATA_DIR;
    else process.env.FW_DATA_DIR = prev;
    cleanupRoot(root);
  }
});

test('migrate: destino con datos → exit 3 sin tocar legacy', () => {
  const root = makeTmpRoot();
  const prev = process.env.FW_DATA_DIR;
  try {
    const legacyDir = join(root, '.framework');
    const destDir = join(root, 'dest-con-datos');
    mkdirSync(legacyDir, { recursive: true });
    process.env.FW_DATA_DIR = destDir;

    const legacyDb = openDb({ dataDir: legacyDir });
    legacyDb.prepare(`INSERT INTO lessons (ts,kind,text,source,floor) VALUES (?,?,?,?,?)`)
      .run(new Date().toISOString(), 'pattern', 'legacy', 'test', 0.1);
    legacyDb.close();

    const destDb = openDb({ dataDir: destDir });
    destDb.prepare(`INSERT INTO lessons (ts,kind,text,source,floor) VALUES (?,?,?,?,?)`)
      .run(new Date().toISOString(), 'constraint', 'destino previo', 'test', 0.45);
    destDb.close();

    const r = migrate(root);
    assert.equal(r.exitCode, 3);
    assert.equal(r.json.migrated, false);
    assert.ok(existsSync(join(legacyDir, 'fw.db')));
  } finally {
    if (prev === undefined) delete process.env.FW_DATA_DIR;
    else process.env.FW_DATA_DIR = prev;
    cleanupRoot(root);
  }
});
