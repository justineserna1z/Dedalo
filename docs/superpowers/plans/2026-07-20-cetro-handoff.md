# cetro handoff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement `cetro handoff` — a command that snapshots the in-flight state of the current task (git status, active plan, next step, session note, ticket) so an agent in a different editor (Cursor, Codex) can resume without re-deriving context, per `docs/SPEC_HANDOFF.md`.

**Architecture:** New pure module `fw/lib/handoff.mjs` (write/show/clear), wired into the existing thin dispatcher in `fw/fw.mjs` (same pattern as every other `cetro` command). Writes two files per invocation: `.framework/session.json` (source of truth, already gitignored) and `HANDOFF_SESSION.md` at repo root (human-readable render, generated, newly gitignored). No database, no new dependencies, no network calls — git status is read via `child_process.execFileSync('git', ...)`.

**Tech Stack:** Node.js ≥22.5 stdlib only (`node:fs`, `node:path`, `node:child_process`, `node:test` for tests). PowerShell 5.1 for the two touched `.ps1` scripts.

## Global Constraints

- **[ARCH-02] Cero dependencias en `fw/`** — solo Node stdlib. No `npm install` de nada.
- **[ARCH-03] Módulo puro + dispatcher delgado** — la lógica vive en `fw/lib/handoff.mjs`; `fw/fw.mjs` solo parsea flags y enruta.
- **Contrato CLI** (`docs/SPEC_CLI_CONTRACT.md`): todo comando acepta `--json` (imprime solo JSON válido, sin decoración) y `--quiet`; sin `--json`, salida humana en español con tildes correctas; exit codes estables — 0 éxito, 1 error de uso, 2 precondición no-fatal, 3 error de datos.
- **`--next` es el único flag obligatorio** en escritura manual (`docs/SPEC_HANDOFF.md`) — sin él, exit 1.
- **`--auto` nunca inventa contenido narrativo** — solo refresca campos objetivos (git, timestamp) y conserva `plan`/`next`/`nota`/`ticket` previos; si no hay snapshot previo, crea uno mínimo con `next: "(sin definir aún)"` sin fallar.
- **No leer el diff completo** — solo branch + conteo de archivos + hasta 20 nombres (`git status --porcelain`), nunca `git diff` completo (evita snapshots gigantes / fugas de contenido).
- **`HANDOFF_SESSION.md` y `.framework/session.json` son estado efímero — gitignorados, nunca versionados.**
- **Scripts `.ps1` en ASCII puro en su propio código** (comentarios/lógica); el contenido de plantillas que generan sí usa español UTF-8 sin BOM (`Write-Utf8NoBom`, ya definida en ambos scripts tocados).
- **Español UTF-8** en toda salida humana y en los `.md`/`.json` generados — jamás corromper tildes/ñ.
- Verificación mecánica antes de cada commit: `node --check` de cada archivo `.mjs` tocado + `node --test fw/test/*.test.mjs` en verde + el comando nuevo corrido en vivo + greps de confirmación.
- **Telemetría obligatoria por tarea** (ticket `TKT-178` en Memphigram, proyecto Dédalo): cada una de las 4 tareas de este plan abre con `cetro task-start --task TKT-178.N` y cierra con `cetro task-close --task TKT-178.N ...` (ver detalle en cada tarea). Gap real encontrado 2026-07-20 revisando `tier-report`: 27/30 filas de `fw.db` tienen `tokens`/`costo_real` en `null` porque nadie corre `task-start` antes de `task-close` en la práctica — este plan es el primer caso donde se sigue el ritual completo a propósito.

---

## File Structure

- **Create:** `fw/lib/handoff.mjs` — `gitStatusSummary`, `handoffWrite`, `handoffShow`, `handoffClear` (y `renderMarkdown` interno).
- **Create:** `fw/test/handoff.test.mjs` — tests con `fw/test/helpers.mjs` (repo git temporal).
- **Modify:** `fw/fw.mjs` — import, `BOOLEAN_FLAGS`, línea de `usage()`, `case 'handoff'`.
- **Modify:** `.gitignore` (raíz de Dédalo) — agregar `HANDOFF_SESSION.md`.
- **Modify:** `templates/CLAUDE.base.md` — regla nueva en "Flujo de trabajo" para proyectos consumidores.
- **Modify:** `HANDOFF.md` (raíz de Dédalo) — nota de continuidad de sesión para el propio repo.
- **Modify:** `scripts/init-project.ps1` — agrega `HANDOFF_SESSION.md` al `.gitignore` de proyectos consumidores nuevos.
- **Create:** `.claude/settings.json` (raíz de Dédalo) — hook `Stop` que corre `cetro handoff --auto` como respaldo automático.

---

### Task 1: `fw/lib/handoff.mjs` — módulo núcleo (write/show/clear)

**Files:**
- Create: `fw/lib/handoff.mjs`
- Test: `fw/test/handoff.test.mjs`

**Interfaces:**
- Consumes: `now` de `fw/lib/db.mjs` (ya exportado: `export const now = () => new Date().toISOString();`); `makeTmpRoot`/`cleanupRoot` de `fw/test/helpers.mjs`.
- Produces (usado por Task 2): `gitStatusSummary(root) -> {ok, branch, total, files}`, `handoffWrite(root, flags) -> {exitCode, human, json}`, `handoffShow(root) -> {exitCode, human, json}`, `handoffClear(root) -> {exitCode, human, json}`.

- [ ] **Step 0: Abrir ventana de telemetría**

Run: `node fw/fw.mjs task-start --task TKT-178.1 --root fw`
Expected: `{"task":"TKT-178.1","started_at":"..."}` — abre la ventana para que `task-close` intente auto-importar tokens del transcript si esta tarea corre dentro de una sesión real de Claude Code.

- [ ] **Step 1: Escribir el test de `gitStatusSummary` (con git real)**

Crear `fw/test/handoff.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeTmpRoot, cleanupRoot } from './helpers.mjs';
import { gitStatusSummary, handoffWrite, handoffShow, handoffClear } from '../lib/handoff.mjs';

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
```

- [ ] **Step 2: Correr el test para confirmar que falla**

Run: `node --test fw/test/handoff.test.mjs`
Expected: FAIL — `Cannot find module '../lib/handoff.mjs'`

- [ ] **Step 3: Implementar `gitStatusSummary`**

Crear `fw/lib/handoff.mjs`:

```js
// fw/lib/handoff.mjs — snapshot de sesion en caliente para saltar de editor.
// Spec: docs/SPEC_HANDOFF.md
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { now } from './db.mjs';

const MD_NAME = 'HANDOFF_SESSION.md';
const MAX_FILES = 20;

function sessionPath(root) {
  return join(root, '.framework', 'session.json');
}

function mdPath(root) {
  return join(root, MD_NAME);
}

/** Estado de git local: branch + conteo/lista de archivos sin commitear. Nunca lee el diff completo. */
export function gitStatusSummary(root) {
  try {
    const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    const porcelain = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
    const lines = porcelain.split('\n').filter((l) => l.length > 0);
    const files = lines.slice(0, MAX_FILES).map((l) => l.slice(3).trim());
    return { ok: true, branch, total: lines.length, files };
  } catch {
    return { ok: false, branch: null, total: 0, files: [] };
  }
}
```

- [ ] **Step 4: Correr el test para confirmar que pasa**

Run: `node --test fw/test/handoff.test.mjs`
Expected: PASS (2/2 tests)

- [ ] **Step 5: Escribir el test de `handoffWrite` — falta `--next` en escritura manual**

Agregar a `fw/test/handoff.test.mjs`:

```js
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
```

- [ ] **Step 6: Correr el test para confirmar que falla**

Run: `node --test fw/test/handoff.test.mjs`
Expected: FAIL — `handoffWrite is not a function` (aún no exportada)

- [ ] **Step 7: Implementar `handoffWrite` (modo manual) y el render Markdown**

Agregar a `fw/lib/handoff.mjs`:

```js
function readSession(root) {
  const p = sessionPath(root);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

function writeSessionFile(root, session) {
  writeFileSync(sessionPath(root), JSON.stringify(session, null, 2));
}

function renderMarkdown(session) {
  const gitLine = session.git.ok
    ? `**Branch:** \`${session.git.branch}\` — ${session.git.total} archivo(s) sin commitear` +
      (session.git.files.length ? `:\n${session.git.files.map((f) => `  - ${f}`).join('\n')}` : '')
    : '**Git:** no disponible (sin repo o `git` no encontrado) — estado de archivos no registrado.';

  return [
    '<!-- GENERADO por `cetro handoff`. NO EDITAR A MANO. -->',
    '',
    '# Handoff de sesión',
    '',
    `> Última actualización: ${session.timestamp} (origen: ${session.editor_origen})`,
    '',
    gitLine,
    '',
    '## Ticket',
    session.ticket || '_(sin ticket asociado)_',
    '',
    '## Plan',
    session.plan || '_(sin plan registrado)_',
    '',
    '## Próximo paso',
    session.next,
    '',
    '## Nota de sesión',
    session.nota || '_(sin nota)_',
    '',
  ].join('\n');
}

/** Escritura manual o --auto. --auto nunca inventa plan/next/nota/ticket: conserva lo previo. */
export function handoffWrite(root, flags = {}) {
  if (!flags.auto && !flags.next) {
    return {
      exitCode: 1,
      human: 'falta --next (próximo paso obligatorio para guardar un handoff)',
      json: { error: 'falta --next', code: 'usage_error' },
    };
  }

  const prev = readSession(root) ?? {};
  const git = gitStatusSummary(root);

  const session = {
    timestamp: now(),
    editor_origen: flags.editor ?? prev.editor_origen ?? 'desconocido',
    git,
    plan: flags.auto ? (prev.plan ?? null) : (flags.plan ?? null),
    next: flags.auto ? (prev.next ?? '(sin definir aún)') : flags.next,
    nota: flags.auto ? (prev.nota ?? null) : (flags.nota ?? null),
    ticket: flags.auto ? (prev.ticket ?? null) : (flags.ticket ?? null),
  };

  writeSessionFile(root, session);
  writeFileSync(mdPath(root), renderMarkdown(session));

  const exitCode = git.ok ? 0 : 2;
  const human = git.ok
    ? `handoff guardado — branch ${git.branch}, ${git.total} archivo(s) sin commitear`
    : 'handoff guardado — sin git (no se registró estado de archivos)';
  return { exitCode, human, json: { ok: true, session } };
}
```

- [ ] **Step 8: Correr el test para confirmar que pasa**

Run: `node --test fw/test/handoff.test.mjs`
Expected: PASS (3/3 tests)

- [ ] **Step 9: Escribir los tests de escritura manual completa, `handoffShow` y `handoffClear`**

Agregar a `fw/test/handoff.test.mjs`:

```js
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
```

- [ ] **Step 10: Correr el test para confirmar que falla**

Run: `node --test fw/test/handoff.test.mjs`
Expected: FAIL — `handoffShow is not a function`, `handoffClear is not a function`

- [ ] **Step 11: Implementar `handoffShow` y `handoffClear`**

Agregar a `fw/lib/handoff.mjs`:

```js
export function handoffShow(root) {
  const session = readSession(root);
  if (!session) {
    return { exitCode: 0, human: 'no hay handoff pendiente', json: { exists: false } };
  }
  return { exitCode: 0, human: renderMarkdown(session), json: { exists: true, session } };
}

export function handoffClear(root) {
  let removed = 0;
  for (const p of [sessionPath(root), mdPath(root)]) {
    if (existsSync(p)) {
      unlinkSync(p);
      removed++;
    }
  }
  return {
    exitCode: 0,
    human: removed ? `handoff eliminado (${removed} archivo(s))` : 'no había handoff que limpiar',
    json: { removed },
  };
}
```

- [ ] **Step 12: Correr toda la suite de handoff para confirmar que pasa**

Run: `node --test fw/test/handoff.test.mjs`
Expected: PASS (9/9 tests)

- [ ] **Step 13: Correr `node --check` sobre el módulo nuevo**

Run: `node --check fw/lib/handoff.mjs`
Expected: sin salida (sin errores de sintaxis)

- [ ] **Step 14: Correr toda la suite de `fw/test/` para confirmar que nada se rompió**

Run: `node --test fw/test/*.test.mjs`
Expected: PASS (todos los tests existentes + los 9 nuevos)

- [ ] **Step 15: Cerrar telemetría (`cetro task-close`)**

Run: `node fw/fw.mjs task-close --task TKT-178.1 --tipo feature --clase estandar --modelo sonnet --resultado aprobado --dur <minutos reales> --est 45 --archivos "fw/lib/handoff.mjs,fw/test/handoff.test.mjs" --root fw`
Expected: `tokens: ...` en la salida humana (con nota de import si no hubo transcript, o valores reales si sí) — nunca se inventa el costo si no hay dato.

- [ ] **Step 16: Commit**

```bash
git add fw/lib/handoff.mjs fw/test/handoff.test.mjs
git commit -m "feat(fw): agrega fw/lib/handoff.mjs - snapshot de sesion en caliente (SPEC_HANDOFF)"
```

---

### Task 2: Wiring del comando `cetro handoff` en el dispatcher

**Files:**
- Modify: `fw/fw.mjs`

**Interfaces:**
- Consumes: `handoffWrite`, `handoffShow`, `handoffClear` de `fw/lib/handoff.mjs` (Task 1).

- [ ] **Step 0: Abrir ventana de telemetría**

Run: `node fw/fw.mjs task-start --task TKT-178.2 --root fw`
Expected: `{"task":"TKT-178.2","started_at":"..."}`

- [ ] **Step 1: Importar el módulo**

En `fw/fw.mjs`, después de la línea `import { runMcpServer, mcpHelp, mcpListJson } from './lib/mcp-server.mjs';` (línea 21), agregar:

```js
import { handoffWrite, handoffShow, handoffClear } from './lib/handoff.mjs';
```

- [ ] **Step 2: Agregar `auto`, `show` y `clear` a `BOOLEAN_FLAGS`**

En `fw/fw.mjs` línea 26, reemplazar:

```js
const BOOLEAN_FLAGS = new Set(['json', 'quiet', 'verify', 'open', 'force', 'no-lessons', 'no-boost', 'dry-run', 'apply', 'help']);
```

por:

```js
const BOOLEAN_FLAGS = new Set(['json', 'quiet', 'verify', 'open', 'force', 'no-lessons', 'no-boost', 'dry-run', 'apply', 'help', 'auto', 'show', 'clear']);
```

(Sin esto, `cetro handoff --auto` trataría el siguiente token posicional como valor de `--auto` — mismo bug de clase que el ya documentado en `HANDOFF.md` para `icaro --json`.)

- [ ] **Step 3: Agregar la línea de uso**

En `fw/fw.mjs`, dentro de `usage()`, después de la línea `  fw mcp [--help]                                servidor MCP stdio (tools fw_*)` agregar:

```js
  fw handoff --next "..." [--plan "..."] [--nota "..."] [--ticket "..."]
                                   guarda snapshot de sesion en caliente (SPEC_HANDOFF.md)
  fw handoff --show               muestra el ultimo snapshot guardado
  fw handoff --clear              borra el snapshot guardado
```

- [ ] **Step 4: Agregar el `case 'handoff'` al switch**

En `fw/fw.mjs`, después del bloque `case 'mcp': { ... break; }` (antes de `default: {`), agregar:

```js
      case 'handoff': {
        if (flags.show) {
          emit(handoffShow(root), flags);
          break;
        }
        if (flags.clear) {
          emit(handoffClear(root), flags);
          break;
        }
        emit(handoffWrite(root, flags), flags);
        break;
      }
```

- [ ] **Step 5: Correr `node --check` sobre el dispatcher**

Run: `node --check fw/fw.mjs`
Expected: sin salida

- [ ] **Step 6: Probar en vivo — escritura manual sin `--next` (debe fallar con exit 1)**

Run: `node fw/fw.mjs handoff --root fw --json; echo "exit:$?"`
Expected: `{"error":"falta --next","code":"usage_error"}` seguido de `exit:1`

- [ ] **Step 7: Probar en vivo — escritura manual completa**

Run: `node fw/fw.mjs handoff --root fw --next "verificar Task 2 en vivo" --plan "cetro handoff" --nota "prueba manual del wiring" --ticket "TKT-999" --json`
Expected: JSON con `"ok":true` y `session.next` = `"verificar Task 2 en vivo"`; se crea `fw/.framework/session.json` y `fw/HANDOFF_SESSION.md`

- [ ] **Step 8: Probar en vivo — `--show`**

Run: `node fw/fw.mjs handoff --root fw --show`
Expected: imprime el Markdown renderizado, incluyendo `TKT-999` y `verificar Task 2 en vivo`

- [ ] **Step 9: Probar en vivo — `--clear`**

Run: `node fw/fw.mjs handoff --root fw --clear --json && node fw/fw.mjs handoff --root fw --show --json`
Expected: `{"removed":2}` seguido de `{"exists":false}`

- [ ] **Step 10: Grep de confirmación — el comando aparece en `usage()` y el dispatcher**

Run: `grep -n "case 'handoff'" fw/fw.mjs && grep -n "fw handoff" fw/fw.mjs`
Expected: ambas líneas encontradas

- [ ] **Step 11: Correr toda la suite de tests una vez más**

Run: `node --test fw/test/*.test.mjs`
Expected: PASS (sin regresiones)

- [ ] **Step 12: Cerrar telemetría (`cetro task-close`)**

Run: `node fw/fw.mjs task-close --task TKT-178.2 --tipo feature --clase mecanica --modelo sonnet --resultado aprobado --dur <minutos reales> --est 20 --archivos "fw/fw.mjs" --root fw`
Expected: telemetría registrada, igual criterio que Task 1 sobre tokens/costo.

- [ ] **Step 13: Commit**

```bash
git add fw/fw.mjs
git commit -m "feat(fw): expone cetro handoff en el dispatcher (write/show/clear)"
```

---

### Task 3: Documentación y `.gitignore` (Capa A de portabilidad)

**Files:**
- Modify: `.gitignore` (raíz de Dédalo)
- Modify: `templates/CLAUDE.base.md`
- Modify: `HANDOFF.md` (raíz de Dédalo)
- Modify: `scripts/init-project.ps1`

**Interfaces:** Ninguna — solo texto/plantillas. No depende de código de Task 1/2 para escribirse, pero documenta el comando que ya existe.

- [ ] **Step 0: Abrir ventana de telemetría**

Run: `node fw/fw.mjs task-start --task TKT-178.3 --root fw`
Expected: `{"task":"TKT-178.3","started_at":"..."}`

- [ ] **Step 1: Agregar `HANDOFF_SESSION.md` al `.gitignore` de Dédalo**

En `.gitignore` (raíz), el archivo actual es:

```
.framework/
node_modules/
docs/.framework/
fw/docs/.framework/
.framework/
```

Agregar al final:

```
HANDOFF_SESSION.md
```

- [ ] **Step 2: Agregar la regla de descubrimiento a `templates/CLAUDE.base.md`**

En `templates/CLAUDE.base.md`, dentro de la sección `## Flujo de trabajo (obligatorio)`, después de la viñeta que empieza con `- **Al empezar cualquier tarea no trivial, correr \`cetro lessons-search...`, agregar una viñeta nueva:

```markdown
- **Antes de arrancar, revisar si existe `HANDOFF_SESSION.md`** en la raíz del
  proyecto — es el snapshot de la última sesión interrumpida (plan, próximo
  paso, ticket activo, estado de git). Si existe, leerlo primero en vez de
  preguntar "¿en qué estábamos?". Al terminar de absorberlo (o cerrar la
  tarea), correr `cetro handoff --clear`.
```

- [ ] **Step 3: Agregar nota de continuidad de sesión a `HANDOFF.md` (Dédalo mismo)**

En `HANDOFF.md`, después del bloque de cita inicial (líneas 1-14, terminan en `...que listaba doctor/onboard/… como "pendiente" estaba **desactualizado**.`), agregar un párrafo nuevo:

```markdown
> **Continuidad de sesión en caliente:** si esta sesión se corta a mitad de
> tarea, correr `cetro handoff --next "..." [--plan "..."] [--nota "..."]
> [--ticket "..."]` antes de cerrar. El próximo agente (en cualquier editor)
> lee `HANDOFF_SESSION.md` en la raíz — ver `docs/SPEC_HANDOFF.md`.
```

- [ ] **Step 4: Propagar el `.gitignore` de `HANDOFF_SESSION.md` a proyectos consumidores nuevos**

En `scripts/init-project.ps1`, el bloque actual (líneas 77-90) es:

```powershell
# 7. .gitignore: .framework/ es config LOCAL por maquina (data_dir apunta a
# %LOCALAPPDATA% de cada persona) -- NUNCA debe versionarse, o cada clon
# heredaria la ruta local de quien lo commiteo por error. Gap real
# encontrado 2026-07-08: no existia esta entrada en ningun proyecto.
$gitignorePath = Join-Path $ProjectPath ".gitignore"
$ignoreLine = ".framework/"
$existing = if (Test-Path $gitignorePath) { Get-Content $gitignorePath -Raw -Encoding UTF8 } else { "" }
if ($existing -notmatch [regex]::Escape($ignoreLine)) {
    $sep = if ($existing -and -not $existing.EndsWith("`n")) { "`n" } else { "" }
    Write-Utf8NoBom $gitignorePath ($existing + $sep + "$ignoreLine`n")
    Write-Host "  + .gitignore (.framework/ agregado)"
} else {
    Write-Host "  = .gitignore ya ignora .framework/"
}
```

Reemplazar por (misma lógica, ahora con dos líneas a asegurar):

```powershell
# 7. .gitignore: .framework/ es config LOCAL por maquina (data_dir apunta a
# %LOCALAPPDATA% de cada persona) -- NUNCA debe versionarse, o cada clon
# heredaria la ruta local de quien lo commiteo por error. Gap real
# encontrado 2026-07-08: no existia esta entrada en ningun proyecto.
# HANDOFF_SESSION.md (docs/SPEC_HANDOFF.md) es estado efimero de sesion --
# mismo motivo, nunca se versiona.
$gitignorePath = Join-Path $ProjectPath ".gitignore"
$ignoreLines = @(".framework/", "HANDOFF_SESSION.md")
$existing = if (Test-Path $gitignorePath) { Get-Content $gitignorePath -Raw -Encoding UTF8 } else { "" }
foreach ($ignoreLine in $ignoreLines) {
    if ($existing -notmatch [regex]::Escape($ignoreLine)) {
        $sep = if ($existing -and -not $existing.EndsWith("`n")) { "`n" } else { "" }
        $existing = $existing + $sep + "$ignoreLine`n"
        Write-Host "  + .gitignore ($ignoreLine agregado)"
    } else {
        Write-Host "  = .gitignore ya ignora $ignoreLine"
    }
}
Write-Utf8NoBom $gitignorePath $existing
```

- [ ] **Step 5: Grep de confirmación**

Run: `grep -n "HANDOFF_SESSION.md" .gitignore templates/CLAUDE.base.md HANDOFF.md scripts/init-project.ps1`
Expected: al menos una coincidencia en cada uno de los 4 archivos

- [ ] **Step 6: Cerrar telemetría (`cetro task-close`)**

Run: `node fw/fw.mjs task-close --task TKT-178.3 --tipo docs --clase mecanica --modelo sonnet --resultado aprobado --dur <minutos reales> --est 20 --archivos ".gitignore,templates/CLAUDE.base.md,HANDOFF.md,scripts/init-project.ps1" --root fw`
Expected: telemetría registrada.

- [ ] **Step 7: Commit**

```bash
git add .gitignore templates/CLAUDE.base.md HANDOFF.md scripts/init-project.ps1
git commit -m "docs(handoff): documenta cetro handoff en CLAUDE.base.md, HANDOFF.md y gitignore (SPEC_HANDOFF)"
```

---

### Task 4: Hook `Stop` de auto-guardado en Claude Code (respaldo)

**Files:**
- Create: `.claude/settings.json` (raíz de Dédalo)

**Interfaces:** Consume `cetro handoff --auto` (Task 2), invocado directamente vía `node fw/fw.mjs` (ruta relativa a la raíz del repo, sin depender de que `cetro` esté en el PATH).

- [ ] **Step 0: Abrir ventana de telemetría**

Run: `node fw/fw.mjs task-start --task TKT-178.4 --root fw`
Expected: `{"task":"TKT-178.4","started_at":"..."}`

- [ ] **Step 1: Crear `.claude/settings.json` con el hook `Stop`**

No existe `.claude/settings.json` en la raíz de Dédalo (solo `.claude/settings.local.json`, que es personal). Crear:

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node fw/fw.mjs handoff --auto --quiet || exit 0"
          }
        ]
      }
    ]
  }
}
```

- [ ] **Step 2: Validar que el JSON es válido**

Run: `node -e "JSON.parse(require('fs').readFileSync('.claude/settings.json', 'utf8')); console.log('ok')"`
Expected: `ok`

- [ ] **Step 3: Probar el comando del hook directamente (simulando lo que Claude Code va a correr)**

Run: `node fw/fw.mjs handoff --auto --quiet --root fw; echo "exit:$?"`
Expected: `exit:0` o `exit:2` (según haya git en `fw/` — no debe lanzar excepción ni imprimir nada por `--quiet`)

- [ ] **Step 4: Confirmar que el snapshot quedó actualizado**

Run: `node fw/fw.mjs handoff --root fw --show --json`
Expected: JSON con `"exists":true` y un `timestamp` reciente (el de Step 3)

- [ ] **Step 5: Limpiar el snapshot de prueba para no dejar estado de prueba en el repo real**

Run: `node fw/fw.mjs handoff --root fw --clear --json`
Expected: `{"removed":2}` (o `{"removed":1}` si `HANDOFF_SESSION.md` no llegó a crearse por `--quiet`)

- [ ] **Step 6: Cerrar telemetría (`cetro task-close`)**

Run: `node fw/fw.mjs task-close --task TKT-178.4 --tipo feature --clase mecanica --modelo sonnet --resultado aprobado --dur <minutos reales> --est 15 --archivos ".claude/settings.json" --root fw`
Expected: telemetría registrada.

- [ ] **Step 7: Commit**

```bash
git add .claude/settings.json
git commit -m "feat(claude-code): hook Stop ejecuta cetro handoff --auto como respaldo (SPEC_HANDOFF)"
```

---

## Definición de éxito

- `node --test fw/test/*.test.mjs` en verde (incluye las 9 pruebas nuevas de `handoff.test.mjs`).
- `cetro handoff --next "..."` (o `node fw/fw.mjs handoff --root <proj> --next "..."`) escribe `.framework/session.json` + `HANDOFF_SESSION.md`, funciona igual desde Claude Code, Cursor o una terminal suelta.
- `cetro handoff --show` y `cetro handoff --clear` funcionan sin argumentos adicionales.
- `HANDOFF_SESSION.md` y `.framework/session.json` nunca aparecen en `git status` como trackeables (gitignorados).
- El hook `Stop` corre sin bloquear la sesión de Claude Code aunque `cetro handoff` falle.
- `templates/CLAUDE.base.md` y `HANDOFF.md` documentan el flujo para que cualquier agente futuro (incluido uno en Cursor/Codex) lo descubra sin preguntar.
- `node fw/fw.mjs status --root fw --json` muestra 4 filas nuevas (`TKT-178.1`..`TKT-178.4`) en `tasks` — con tokens reales si el auto-import de transcript funcionó dentro de esta sesión, o con `import_note` explicando por qué no si no.
