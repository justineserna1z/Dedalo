# 2026-07-07 — Tarea 1: migración de DBs fuera de OneDrive

> Segundo codex-prompt archivado. Ejecutor: Cursor. Commit sin push (orquestador verifica).

## Prompt original

Trabajas en Dédalo. Antes de escribir código, lee en este orden:
1. HANDOFF.md — la tarea 0 ya está COMPLETADA; tu tarea es la #1.
2. docs/DECISIONS_LOG.md — decisiones CERRADAS, vinculantes.
3. docs/SPEC_DATA_LAYER.md §1 ("Ubicación real, fuera de OneDrive") — tu spec.
4. docs/SPEC_CLI_CONTRACT.md — contrato que tu código debe cumplir
   (--json, --root, exit codes 0/1/2/3/4, params desde defaults.json).

CONTEXTO: fw.db hoy vive en `<root>/.framework/fw.db` — dentro del repo, que
está en OneDrive. SQLite escribiéndose en carpeta sincronizada = riesgo de
corrupción conocido. Hay que sacarla, dejando en el repo solo un puntero.

TU TAREA (2 partes):

PARTE A — Resolución de ruta de datos (en fw/lib/db.mjs):
La ruta de fw.db se resuelve en este orden de precedencia:
  1. env FW_DATA_DIR (ya existe como escape hatch de tests — no romperlo)
  2. .framework/config.json → clave "data_dir" (ruta absoluta)
  3. default: %LOCALAPPDATA%\fw\<slug>\fw.db
     donde slug = <nombre-de-carpeta-del-root>-<hash8> y hash8 = primeros 8
     hex de sha256 de la ruta absoluta normalizada de
     normaliza: path.resolve + minúsculas + separadores unificados, para que
     el mismo proyecto dé siempre el mismo slug).
Al resolver por defecto (caso 3): crear el directorio
"data_dir" en .framework/config.json para que quede explícito y auditable.

PARTE B — Comando `fw migrate`:
- Detecta una fw.db legacy en <root>/.framework/fw.db.
- Si no hay legacy: exit 0 con mensaje "nada que migrar" (idempotente).
- Si hay: copia la DB a la ubicación nueva (si ya existe una DB destino con
  datos, DETENTE con exit 3 y mensaje claro — no fusiona ni sobrescribe),
  abre la copia y corre PRAGMA integrity_check; solo si devuelve "ok" borra
  la legacy y escribe data_dir en config.json. Si integrity_check falla:
  exit 3, conserva la legacy intacta, borra la copia.
- Reporta en humano y soporta --json: {migrated, from, to, integrity, lessons}.

RESTRICCIONES:
- Cero dependencias [ARCH-02]. No toques scripts/*.ps1, assets/, specs.
- Los comandos existentes no cambian de semántica: con FW_DATA_DIR seteado,
  los 19 tests actuales deben seguir pasando SIN modificar tests (si tu
  cambio rompió compatibilidad — arréglalo en tu código, no en el test).
- Rutas nuevas a defaults.json solo si hay parámetros de comportamiento
  (probablemente no los hay — esto es resolución de ruta, no umbral).
- Agrega tests nuevos en fw/test/: slug determinista (mismo root → mismo
  slug, roots distintos → slugs distintos), precedencia FW_DATA_DIR >
  config.json > default, y migrate idempotente (dos corridas seguidas).

VERIFICACIÓN OBLIGATORIA antes de commitear:
1. node --check de cada archivo tocado.
2. node --test fw/test/*.test.mjs → todos en verde (19 previos + los nuevos).
3. EN VIVO, desde la raíz del repo:
   node fw/fw.mjs migrate --root fw
   → debe mover la DB real a %LOCALAPPDATA%\fw\fw-<hash8>\fw.db
4. node fw/fw.mjs status --root fw → 8 lecciones, incluida la firmada
   "Fable 5, despedida" (es el canario: si falta, la migración corrompió datos).
5. node fw/fw.mjs lessons-search --root fw "streaming de chat" → devuelve la
   constraint SSE/Coolify con score ~0.7.
6. Confirmar que fw/.framework/fw.db YA NO existe y que config.json
   contiene "data_dir".
7. Segunda corrida de migrate → "nada que migrar", exit 0.

COMMIT: "fw migrate: DBs fuera de OneDrive (FW_DATA_DIR -> config -> LOCALAPPDATA, integrity_check)"
Commitea SIN push — el orquestador verifica y pushea.

## Resultado

| Verificación | Resultado |
|---|---|
| `node --check` (4 archivos) | OK |
| `node --test fw/test/*.test.mjs` | 26/26 (19 previos + 7 nuevos) |
| `fw migrate --root fw` (1ª corrida) | `fw\.framework\fw.db` → `C:\Users\justi\AppData\Local\fw\fw-e5133689\fw.db` (8 lecciones, integrity ok) |
| `fw status --root fw` | 8 lecciones (3 constraint + 1 incident + 3 pattern + 1 preference) |
| `fw lessons-search "streaming de chat"` | constraint SSE/Coolify score 0.768 |
| `fw/.framework/fw.db` | eliminado |
| `config.json` → `data_dir` | `C:\Users\justi\AppData\Local\fw\fw-e5133689` |
| `fw migrate` (2ª corrida) | "nada que migrar", exit 0 |

## Archivos tocados

- `fw/lib/db.mjs` — `resolveDataDir`, `computeProjectSlug`, `normalizeRootPath`, `getDefaultDataDir`, `getLegacyDbPath`
- `fw/lib/migrate.mjs` — comando migrate (nuevo)
- `fw/fw.mjs` — case `migrate` en dispatcher
- `fw/test/migrate.test.mjs` — 7 tests nuevos (slug, precedencia, idempotencia, destino con datos)
