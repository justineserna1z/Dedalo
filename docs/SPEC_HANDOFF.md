# SPEC — Handoff de sesión en caliente (`cetro handoff`)

> Objetivo: si a Justin se le acaban los créditos de Claude Code (o quiere saltar
> a Cursor/Codex/opencode por cualquier razón) a mitad de una tarea, el agente
> que retoma en otro editor debe poder continuar sin re-derivar contexto.
> Complementa `SPEC_PORTABILITY.md` (conocimiento institucional de proyecto,
> universal) y `SPEC_ONBOARDING.md` (`fw onboard`, agente nuevo en proyecto con
> historia) — este spec cubre el hueco que ninguno de los dos cubre: el estado
> **efímero de una tarea en curso** (plan activo, próximo paso, decisiones aún
> no destiladas a `DECISIONS_LOG.md`/lecciones). Escrito 2026-07-20.

## Por qué no alcanza lo que ya existe

- `fw onboard` reconstruye memoria **de proyecto** (decisiones, incidentes,
  lecciones ya destiladas). No sabe qué estabas haciendo en los últimos 20
  minutos de conversación.
- `task-start`/`task-close` son telemetría **post-hoc** (duración/costo de una
  tarea ya cerrada), no un snapshot de "dónde me quedé" a mitad de camino.
- Los tres editores (Claude Code, Cursor, Codex) no comparten transcript de
  conversación entre sí — no hay forma de portar eso directamente. Lo único
  portable es lo que el agente saliente **decide anotar** antes de irse.

## Diseño

### Encaje

Nuevo módulo `fw/lib/handoff.mjs` + comando `cetro handoff`, mismo patrón que
el resto de `fw/` ([ARCH-02] cero dependencias, [ARCH-03] módulo puro +
dispatcher delgado, contrato `--json`/exit codes de `SPEC_CLI_CONTRACT.md`).
Reusa Capa A y B de `SPEC_PORTABILITY.md` en vez de inventar un canal nuevo:

- **Capa A**: una línea en `CLAUDE.md` → propagada por `sync-agents.ps1` a
  `AGENTS.md`/`.cursor/rules/framework.mdc`/`GEMINI.md`: *"Si existe
  `HANDOFF_SESSION.md` en la raíz, leerlo primero — es el estado de la última
  sesión interrumpida."* Así Cursor/Codex lo descubren solo con abrir el repo.
- **Capa B**: el comando corre igual desde cualquier editor/terminal vía `cetro`.
- No usa Capa C (MCP) ni consulta Memphigram desde `fw/` — el contenido
  narrativo lo pasa el agente saliente como argumento, ya que vive en su
  conversación y no en ningún store que `fw` pueda leer solo. Evita agregar una
  integración nueva a un módulo de cero dependencias.

### Comandos

**Escritura:** `cetro handoff --next "..." [--plan "..."] [--nota "..."] [--ticket "TKT-142: ..."] [--auto] [--json]`

- `--next` es el único obligatorio. Sin próximo paso concreto, el handoff no
  sirve para retomar — falta → exit 1 (error de uso).
- `--plan`, `--nota`, `--ticket`: texto libre, opcionales, redactados por el
  agente saliente con criterio (qué se decidió que aún no está en
  `DECISIONS_LOG.md`/lecciones, estado del ticket activo de Memphigram si hay
  uno — texto que el agente ya conoce de la conversación, no se consulta la
  API de Memphigram desde `fw/`).
- Calcula localmente (sin red): branch actual + `git status --porcelain`
  resumido — conteo de archivos por estado + hasta 20 nombres, **no el diff
  completo** (evita snapshots gigantes y fugas accidentales de contenido
  sensible en archivos no revisados).
- `--auto` (usado por el hook, ver abajo): omite `--plan/--next/--nota/--ticket`,
  solo refresca los campos objetivos (branch, archivos, timestamp) y conserva
  el último plan/próximo paso/nota escritos a mano. Nunca inventa contenido
  narrativo.

**Lectura:** `cetro handoff --show [--json]` — reimprime el estado actual. Si
no hay snapshot: `{"exists": false}` / "no hay handoff pendiente" — estado
válido, exit 0, no error.

**Limpieza:** `cetro handoff --clear` — borra `session.json` y
`HANDOFF_SESSION.md` una vez que el agente que retoma absorbió el contenido
(o lo destiló a `DECISIONS_LOG.md`/lecciones/plan real). Evita que quede un
handoff viejo describiendo un estado que ya no es cierto.

### Salida (siempre ambas)

| Archivo | Rol | Git |
|---|---|---|
| `.framework/session.json` | Fuente de verdad, parseable | Gitignorado (`.framework/` ya está en `.gitignore`) |
| `HANDOFF_SESSION.md` (raíz) | Vidriera legible, generada del JSON, banner "GENERADO por `cetro handoff`, no editar a mano" | **Nuevo**: agregar a `.gitignore` — es estado efímero de sesión, no conocimiento destilado; si algo ahí resulta valioso se promueve a mano a `DECISIONS_LOG.md`/lecciones |

Campos de `session.json`: `timestamp`, `editor_origen` (best-effort, `--editor`,
default `"desconocido"`), `branch`, `archivos` (conteo +
lista acotada), `plan`, `next`, `nota`, `ticket`.

### Flujo completo

1. Agente en Claude Code, antes de cerrar: `cetro handoff --next "..." --plan "..." --nota "..." --ticket "..."`.
2. Escribe `session.json` + `HANDOFF_SESSION.md`.
3. Justin abre Cursor/Codex. El entrypoint del editor (generado desde
   `CLAUDE.md`) le indica leer `HANDOFF_SESSION.md` primero si existe.
4. El agente nuevo arranca con plan/próximo paso/nota/ticket sin re-derivar
   contexto ni preguntar "¿en qué estábamos?".
5. Al terminar de absorber (o cerrar la tarea): `cetro handoff --clear`.

### Auto-guardado (respaldo ante corte abrupto)

Hook `Stop` de Claude Code (dispara una vez por turno — barato, no por cada
tool-call) que corre `cetro handoff --auto` en segundo plano. Solo refresca
campos objetivos; nunca inventa `--plan`/`--nota`/`--next` porque el hook no
tiene criterio narrativo. Documentado como **mejora de Claude Code, no
dependencia del proceso** (misma regla que el resto de Capa C en
`SPEC_PORTABILITY.md`): sin el hook, `cetro handoff` manual sigue funcionando
entero. Si no hay snapshot previo cuando el hook dispara por primera vez, crea
uno mínimo (`next: "(sin definir aún)"`) en vez de fallar — el hook nunca debe
romper la sesión.

### Manejo de errores (contrato `SPEC_CLI_CONTRACT.md`)

| Caso | Resultado |
|---|---|
| Escritura manual sin `--next` | exit 1, mensaje de uso |
| Sin repo git inicializado | exit 2 (precondición no-fatal), guarda plan/next/nota/ticket igual, nota "sin git — no se registró estado de archivos" |
| `--show` sin snapshot previo | exit 0, `{"exists": false}` |
| `--auto` sin snapshot previo | crea snapshot mínimo, no falla |
| `--clear` sin snapshot previo | exit 0, no-op silencioso |
| `session.json` corrupto | exit 3, `data_error`, no se sobrescribe |

`--auto` nunca sobrescribe un `session.json` corrupto encontrado al arrancar — devuelve el error de datos en vez de regenerarlo en silencio, para no perder evidencia de qué lo corrompió.

### Testing

`fw/test/handoff.test.mjs`, mismo harness que el resto de `fw/test/`:

- Repo git temporal con archivos staged/unstaged → `session.json` y
  `HANDOFF_SESSION.md` reflejan branch/conteo/lista de archivos correctos.
- Degradación sin git (directorio temporal sin `git init`).
- `--show` con y sin snapshot previo.
- `--auto` preserva `plan`/`next`/`nota`/`ticket` previos y solo actualiza
  timestamp/git.
- `--clear` borra ambos archivos; `--clear` sin snapshot previo no falla.
- Falta de `--next` en escritura manual → exit 1.

Gate de siempre antes de commitear: `node --check` de cada archivo tocado +
`node --test fw/test/*.test.mjs` en verde + comando nuevo corrido en vivo +
grep de confirmación.

## Fuera de alcance de v1 (anotado, no implementado)

- Consultar Memphigram directamente desde `fw/` para autocompletar `--ticket`
  (hoy es texto libre que el agente ya conoce) — evaluar solo si el costo de
  escribirlo a mano resulta real fricción sostenida.
- Snapshot automático por editor que no sea Claude Code (Cursor/Codex no
  tienen hoy un mecanismo de hooks equivalente conocido) — el comando manual
  cubre ese caso igual, solo sin el respaldo automático.
- Historial de handoffs (hoy se sobreescribe, no se versiona) — si en algún
  momento se necesita ver handoffs pasados, promoverlos a mano a
  `docs/codex-prompts/` o a una lección, no acumular archivos.
- **`.cursor/rules/framework.mdc` para Dédalo mismo** — decisión explícita
  2026-07-21: declinado por ahora. Sin ese archivo, un agente nuevo en Cursor
  no descubre `HANDOFF_SESSION.md` solo; hay que pedírselo una vez por sesión
  ("leé HANDOFF_SESSION.md primero"). Agregarlo es trivial (mismo contenido
  que ya lleva `HANDOFF.md`) — se hace el día que esa fricción manual moleste
  de verdad, no antes.

## Verificado en producción (round-trip real, 2026-07-21)

Prueba end-to-end con editores reales, no simulada: un agente en **Cursor**
corrió `cetro handoff --editor cursor --next "..." --plan "..." --nota
"..."` con un token canario en el contenido; una sesión de **Claude Code**,
sin contexto previo de esa escritura, leyó `HANDOFF_SESSION.md` y repitió el
canario correctamente. Confirma el caso de uso completo del spec: el estado
de sesión cruza de un editor a otro solo con el archivo, sin que el agente
que retoma necesite que se le explique nada más.

Detalle no anticipado por el spec original: el agente de Cursor pasó
`--editor cursor` por su cuenta, poblando `editor_origen` con un valor real
en vez de `"desconocido"` — el flag ya documentado funcionó en su primer uso
real sin que nadie lo forzara a propósito.

**Próximos editores** (Codex, opencode, Antigravity): mismo patrón — Capa B
(`cetro handoff`) ya funciona ahí sin cambios; lo único que se agregaría por
editor es su propio archivo de descubrimiento (equivalente a
`.cursor/rules/framework.mdc`) si la fricción de decírselo manualmente
resulta molesta. No requiere tocar `fw/lib/handoff.mjs`.
