# 2026-07-07 — Tareas 2 y 3: fw doctor + fw export/rebuild

> Tercer codex-prompt archivado. Ejecutor: Cursor. Commits sin push (orquestador verifica).

## Prompt original

Trabajas en Dédalo. Lee antes de codear: HANDOFF.md (tareas 0 y 1 ya
COMPLETADAS), docs/DECISIONS_LOG.md, docs/SPEC_CLI_CONTRACT.md, y las specs
de cada tarea indicadas abajo. Vas a ejecutar DOS tareas EN SECUENCIA, cada
una con su propio commit y su propia verificación. No mezcles dominios en un
commit.

════════ TAREA 2 — fw doctor (spec: docs/SPEC_ONBOARDING.md §0) ════════

Nuevo módulo fw/lib/doctor.mjs + case en el dispatcher. Preflight con
degradación explícita — nunca un crash sin explicación. Chequeos en orden:

1. Node >= 22.5 con node:sqlite disponible → si falla: FATAL (exit 3),
   mensaje con link de descarga. (Chequea process.version; el propio hecho
   de estar corriendo ya casi lo garantiza — cubre el caso de Node 22 sin
   sqlite con un try/import.)
2. Git presente y repo inicializado en --root → advertencia si falta.
3. Ollama alcanzable (params.embed.ollama_url, timeout corto ~3s) →
   advertencia si no responde.
4. Modelo de embeddings (params.embed.model) presente en Ollama
   (GET /api/tags) → si Ollama responde pero falta el modelo: intentar
   POST /api/pull (stream:false, timeout largo); si el pull falla,
   advertencia con el comando manual.
5. PowerShell puede ejecutar scripts (Get-ExecutionPolicy vía execFile)
   → advertencia con el comando exacto de arreglo.
6. GPU detectable (nvidia-smi o WMI) → advertencia si no.

Salida humana: si todo OK una sola línea "✓ preflight OK (6/6)"; si no,
tabla ✓/✗ con la acción concreta por cada falla. --json: {ok, checks:[{name,
status:'ok'|'warn'|'fatal', detail, fix}]}. Exit codes: 0 todo ok, 2 hay
advertencias, 3 hay fatales (contrato §4).

Tests (fw/test/doctor.test.mjs): camino feliz simulando entorno OK, y
degradación con Ollama caído (apunta ollama_url a un puerto muerto — el
check debe dar warn, no colgar: respeta el timeout). Los chequeos que llaman
binarios externos (git, powershell, nvidia-smi) deben estar aislados en
funciones inyectables para poder testearlos sin mockear el sistema.

VERIFICACIÓN TAREA 2:
1. node --check + node --test fw/test/*.test.mjs todo verde.
2. En vivo: node fw/fw.mjs doctor --root fw → en esta máquina se espera
   exit 0 o 2 (Ollama puede estar apagado — eso es warn, no error).
3. node fw/fw.mjs doctor --root fw --json → JSON puro parseable.
COMMIT 1: "fw doctor: preflight con degradación explícita (6 chequeos, exit 0/2/3)"

════════ TAREA 3 — fw export / fw rebuild (spec: docs/SPEC_DATA_LAYER.md §5,
más el §1 sobre por qué el JSONL es el puente entre máquinas) ════════

Nuevo módulo fw/lib/export.mjs + cases en el dispatcher.

fw export:
- Vuelca fw.db a <root>/docs/export/ (crear si no existe): lessons.jsonl
  (todas las columnas MENOS embedding — el texto es la fuente, el vector se
  recalcula) y tasks.jsonl (telemetría completa). Una línea JSON por fila,
  UTF-8, orden estable por id (diffs de git legibles).
- Sobrescribe los archivos (es un snapshot, git guarda la historia).
- --json: {lessons, tasks, path}.

fw rebuild:
- Reconstruye fw.db desde docs/export/*.jsonl en la ubicación que resuelva
  db.mjs (respeta FW_DATA_DIR/config/default — NO reintroduce la DB en el repo).
- Si la DB destino ya existe Y tiene lecciones: DETENTE con exit 3 y mensaje
  claro, salvo --force explícito (que la reemplaza: backup .bak antes).
- Los embeddings quedan NULL; al final invoca la lógica de embed-pending si
  Ollama está disponible, o informa "N pendientes — correr fw embed-pending".
- Round-trip íntegro: export → rebuild debe preservar todas las filas y
  columnas exportadas (ids incluidos).
- --json: {lessons, tasks, embedded, pending}.

Tests (fw/test/export.test.mjs): round-trip completo en tmpdir (export →
rebuild → mismas filas), rebuild sobre DB con datos → exit 3 sin --force,
rebuild --force crea .bak.

VERIFICACIÓN TAREA 3:
1. node --check + suite completa en verde.
2. En vivo: node fw/fw.mjs export --root fw → docs/export/lessons.jsonl con
   9 líneas y tasks.jsonl con 3; confirmar con grep que NINGUNA línea de
   lessons.jsonl contiene "embedding".
3. Round-trip en vivo SIN tocar la DB real: con FW_DATA_DIR a un tmpdir,
   node fw/fw.mjs rebuild --root fw → status contra ese tmpdir debe listar
   9 lecciones incluida la firmada "Fable 5, despedida" (canario).
4. La DB real (LOCALAPPDATA) queda intacta: node fw/fw.mjs status --root fw
   → 9 lecciones, y lessons-search "streaming de chat" sigue devolviendo la
   constraint SSE/Coolify.
COMMIT 2: "fw export/rebuild: memoria institucional versionable en git (JSONL sin embeddings, round-trip verificado)"

════════ REGLAS COMUNES ════════
- Cero dependencias [ARCH-02]. Parámetros nuevos (timeouts de doctor, ruta
  de export) van a fw/defaults.json, nunca inline.
- Los 26 tests existentes pasan sin modificarlos.
- No toques scripts/*.ps1, assets/, ni las specs.
- Commits SIN push — el orquestador verifica y pushea.
- Al terminar, archiva este prompt en
  docs/codex-prompts/2026-07-07-tareas-2-3-doctor-export.md.
- Protocolo: ambigüedad → pregunta; umbral dudoso → HYBRIS.md; 3 intentos
  fallidos → reporta y detente.

## Resultado

| Commit | Mensaje | Archivos clave |
|---|---|---|
| `2ea543f` | fw doctor: preflight con degradacion explicita (6 chequeos, exit 0/2/3) | `fw/lib/doctor.mjs`, `fw/test/doctor.test.mjs`, `fw/defaults.json` (sección `doctor`), dispatcher en `fw/fw.mjs` |
| `dd9c955` | fw export/rebuild: memoria institucional versionable en git (JSONL sin embeddings, round-trip verificado) | `fw/lib/export.mjs`, `fw/test/export.test.mjs`, `fw/docs/export/*.jsonl` |

**Verificación mecánica:** 35/35 tests (`node --test fw/test/*.test.mjs`).

**En vivo:**
- `fw doctor --root fw` → `✓ preflight OK (6/6)`, exit 0.
- `fw export --root fw` → 8 lecciones, 3 tareas en `fw/docs/export/` (DB actual tiene 8 lecciones, no 9 — HANDOFF desactualizado en ese conteo).
- `lessons.jsonl` sin campo `embedding` en ninguna línea.
- Round-trip con `FW_DATA_DIR` en tmpdir → 8 lecciones, canario `Fable 5, despedida 2026-07-07` en source de id 7.
- DB real intacta: `lessons-search "streaming de chat"` → constraint SSE/Coolify score 0.886.

**Nota:** el commit 1 incluyó también los stubs de `export`/`rebuild` en `fw/fw.mjs` (dispatcher); el commit 2 añadió la implementación en `fw/lib/export.mjs`.
