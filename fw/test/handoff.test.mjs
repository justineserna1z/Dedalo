import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, existsSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeTmpRoot, cleanupRoot } from '../test-utils/helpers.mjs';
import { gitStatusSummary, handoffWrite, handoffShow, handoffClear } from '../lib/handoff.mjs';

const FW_MJS = join(dirname(fileURLToPath(import.meta.url)), '..', 'fw.mjs');

function initGitRepo(root) {
  execFileSync('git', ['init', '-q'], { cwd: root });
  execFileSync('git', ['config', 'user.email', 'test@test.com'], { cwd: root });
  execFileSync('git', ['config', 'user.name', 'test'], { cwd: root });
  writeFileSync(join(root, 'a.txt'), 'a');
  execFileSync('git', ['add', 'a.txt'], { cwd: root });
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: root });
}

test('gitStatusSummary: repo con archivos modificados y sin trackear', () => {
  const root = makeTmpRoot();
  try {
    initGitRepo(root);
    writeFileSync(join(root, 'a.txt'), 'a modificado');
    writeFileSync(join(root, 'b.txt'), 'nuevo');
    const result = gitStatusSummary(root);
    assert.equal(result.ok, true);
    assert.match(result.branch, /master|main/);
    assert.equal(result.total, 2);
    assert.ok(result.files.some((f) => f.includes('a.txt')));
    assert.ok(result.files.some((f) => f.includes('b.txt')));
  } finally {
    cleanupRoot(root);
  }
});

test('gitStatusSummary: sin repo git — degradación no fatal', () => {
  const root = makeTmpRoot();
  try {
    const result = gitStatusSummary(root);
    assert.equal(result.ok, false);
    assert.equal(result.branch, null);
    assert.equal(result.total, 0);
  } finally {
    cleanupRoot(root);
  }
});

test('handoffWrite manual: sin --next devuelve exitCode 1', () => {
  const root = makeTmpRoot();
  try {
    const result = handoffWrite(root, {});
    assert.equal(result.exitCode, 1);
    assert.equal(result.json.code, 'usage_error');
  } finally {
    cleanupRoot(root);
  }
});

test('handoffWrite manual: camino feliz — escribe session.json y HANDOFF_SESSION.md', () => {
  const root = makeTmpRoot();
  try {
    initGitRepo(root);
    const result = handoffWrite(root, {
      next: 'correr los tests de handoff',
      plan: 'implementar cetro handoff',
      nota: 'el spec ya esta aprobado en docs/SPEC_HANDOFF.md',
      ticket: 'TKT-999: cetro handoff',
    });
    assert.equal(result.exitCode, 0);
    assert.equal(result.json.session.next, 'correr los tests de handoff');
    assert.ok(existsSync(join(root, '.framework', 'session.json')));
    const md = readFileSync(join(root, 'HANDOFF_SESSION.md'), 'utf8');
    assert.match(md, /correr los tests de handoff/);
    assert.match(md, /TKT-999/);
  } finally {
    cleanupRoot(root);
  }
});

test('handoffShow: sin snapshot previo devuelve exists:false', () => {
  const root = makeTmpRoot();
  try {
    const result = handoffShow(root);
    assert.equal(result.exitCode, 0);
    assert.equal(result.json.exists, false);
  } finally {
    cleanupRoot(root);
  }
});

test('handoffShow: con snapshot previo devuelve el contenido', () => {
  const root = makeTmpRoot();
  try {
    handoffWrite(root, { next: 'paso X' });
    const result = handoffShow(root);
    assert.equal(result.json.exists, true);
    assert.equal(result.json.session.next, 'paso X');
  } finally {
    cleanupRoot(root);
  }
});

test('handoffClear: borra session.json y HANDOFF_SESSION.md', () => {
  const root = makeTmpRoot();
  try {
    handoffWrite(root, { next: 'paso X' });
    const result = handoffClear(root);
    assert.equal(result.exitCode, 0);
    assert.equal(result.json.removed, 2);
    assert.equal(existsSync(join(root, '.framework', 'session.json')), false);
    assert.equal(existsSync(join(root, 'HANDOFF_SESSION.md')), false);
  } finally {
    cleanupRoot(root);
  }
});

test('handoffClear: sin snapshot previo no falla', () => {
  const root = makeTmpRoot();
  try {
    const result = handoffClear(root);
    assert.equal(result.exitCode, 0);
    assert.equal(result.json.removed, 0);
  } finally {
    cleanupRoot(root);
  }
});

test('handoffWrite --auto: conserva plan/next/nota/ticket previos, refresca git/timestamp', () => {
  const root = makeTmpRoot();
  try {
    initGitRepo(root);
    handoffWrite(root, { next: 'paso original', plan: 'plan original', nota: 'nota original', ticket: 'TKT-1' });
    writeFileSync(join(root, 'c.txt'), 'nuevo archivo');
    const result = handoffWrite(root, { auto: true });
    assert.equal(result.json.session.next, 'paso original');
    assert.equal(result.json.session.plan, 'plan original');
    assert.equal(result.json.session.ticket, 'TKT-1');
    assert.equal(result.json.session.git.total, 1);
  } finally {
    cleanupRoot(root);
  }
});

test('handoffWrite --auto: sin snapshot previo crea uno minimo, no falla', () => {
  const root = makeTmpRoot();
  try {
    const result = handoffWrite(root, { auto: true });
    assert.equal(result.exitCode, 2);
    assert.equal(result.json.session.next, '(sin definir aún)');
  } finally {
    cleanupRoot(root);
  }
});

test('handoffShow: session.json corrupto devuelve exitCode 3 (error de datos)', () => {
  const root = makeTmpRoot();
  try {
    const sessionFile = join(root, '.framework', 'session.json');
    mkdirSync(join(root, '.framework'), { recursive: true });
    writeFileSync(sessionFile, '{ esto no es json valido ]]]');
    const result = handoffShow(root);
    assert.equal(result.exitCode, 3);
    assert.equal(result.json.code, 'data_error');
  } finally {
    cleanupRoot(root);
  }
});

test('handoffWrite --auto: session.json corrupto devuelve exitCode 3 y no lo sobrescribe', () => {
  const root = makeTmpRoot();
  try {
    const sessionFile = join(root, '.framework', 'session.json');
    mkdirSync(join(root, '.framework'), { recursive: true });
    const garbage = '{ esto no es json valido ]]]';
    writeFileSync(sessionFile, garbage);
    const result = handoffWrite(root, { auto: true });
    assert.equal(result.exitCode, 3);
    assert.equal(result.json.code, 'data_error');
    assert.equal(readFileSync(sessionFile, 'utf8'), garbage);
  } finally {
    cleanupRoot(root);
  }
});

test('CLI end-to-end via dispatcher: fw.mjs handoff --show/--next/--show a traves de node', () => {
  const root = makeTmpRoot();
  try {
    initGitRepo(root);
    const showEmpty = execFileSync(
      'node',
      [FW_MJS, 'handoff', '--root', root, '--show', '--json'],
      { encoding: 'utf8' }
    );
    const showEmptyJson = JSON.parse(showEmpty);
    assert.equal(showEmptyJson.exists, false);

    const writeOut = execFileSync(
      'node',
      [FW_MJS, 'handoff', '--root', root, '--next', 'prueba e2e', '--json'],
      { encoding: 'utf8' }
    );
    const writeJson = JSON.parse(writeOut);
    assert.equal(writeJson.session.next, 'prueba e2e');

    const showAfter = execFileSync(
      'node',
      [FW_MJS, 'handoff', '--root', root, '--show', '--json'],
      { encoding: 'utf8' }
    );
    const showAfterJson = JSON.parse(showAfter);
    assert.equal(showAfterJson.exists, true);
    assert.equal(showAfterJson.session.next, 'prueba e2e');
  } finally {
    cleanupRoot(root);
  }
});
