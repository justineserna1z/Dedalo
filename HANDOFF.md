# HANDOFF — Estado del proyecto y cómo continuar

> Actualizado: 2026-07-07. Escrito para que cualquier agente (Cursor, Codex,
> Claude Code, humano) pueda continuar sin contexto previo. Repo:
> https://github.com/andrewcorpdesing-coder/Dedalo

## Qué es esto

**Dédalo** — framework personal de trabajo con agentes IA, destilado de una
auditoría completa del workspace de Justin (2026-07-06): Aiva (spec-dev), Engram
(workflow 7 etapas, INCIDENT_LOG), NexoContable, HiveMind (multi-agente, 321
tests, EXPERIMENT_LOG) y Anima (FEP/homeostasis). Leer `ARCHITECTURE.md` primero
— las 3 capas (proceso, memoria, regulación) y la convención de nombres (Ícaro,
Cetro, Trono, Hybris).

## Estado: qué está CONSTRUIDO y probado en vivo

| Pieza | Evidencia |
|---|---|
| `fw/fw.mjs` — CLI cero dependencias (Node ≥22.5, `node:sqlite`) | Todos sus comandos corridos en vivo en la máquina de Justin |
| Lecciones con embeddings (EmbeddingGemma vía Ollama, 256 dims MRL) | Búsqueda semántica probada en español: query "streaming de chat" → constraint de SSE/Coolify con score 0.63 sin keywords compartidas |
| `fw gpu-detect` | Corrido real: RTX 4050 6GB → `gemma4:e2b`, `fits_fully_in_vram:false` |
| `fw config telemetry` / `task-start` / `task-close` / `review-add` / `status` / `lesson-add` / `lessons-search` / `embed-pending` | Probados |
| `scripts/init-project.ps1` + `scripts/sync-agents.ps1` (genera AGENTS.md + `.cursor/rules/framework.mdc` + GEMINI.md desde CLAUDE.md) | Probados end-to-end contra proyecto de prueba; tildes verificadas intactas |
| Benchmark de `gemma4:e2b` como advisor local (Ícaro) | 44-56 tok/s; bueno en clasificar/razonar corto/resumir; falla extracción multi-campo; **regla dura: `think:false` en toda llamada** (408→6 tokens) |

`fw.db` actual (en `fw/.framework/`): 8 lecciones reales (incluida una firmada
"Fable 5, despedida 2026-07-07" que sirve de canario — si una migración la
pierde, se rompió la DB) y 2 filas de telemetría (demo + tarea 0).

## Qué está ESPECIFICADO pero NO implementado (el trabajo pendiente)

En orden recomendado de implementación (razones en `ADOPTION.md` Fase A):

0. ✅ **COMPLETADA 2026-07-07** (commit 7815c7e, ejecutor: Cursor; verificada
   independientemente por el orquestador: 19/19 tests, comportamiento intacto,
   JSON puro válido). Refactorización modular: `fw.mjs` = dispatcher, lógica en
   `fw/lib/` (db, embed, lessons, telemetry, gpu), `loadParams()` con merge
   defaults→overrides→env, handlers que devuelven `{exitCode, human, json}`.
   Spec: `docs/SPEC_CLI_CONTRACT.md`.
1. ✅ **COMPLETADA 2026-07-07** (commit f8493b5, ejecutor: Cursor; verificada
   independientemente: 26/26 tests, DB real migrada a
   `%LOCALAPPDATA%\fw\fw-e5133689\fw.db` con integrity_check ok, canario
   presente, legacy eliminada, migrate idempotente). Resolución:
   `FW_DATA_DIR` → `config.json data_dir` → `%LOCALAPPDATA%\fw\<slug>`.
2. ✅ **COMPLETADA 2026-07-07** (commit 2ea543f, Cursor; verificada: 35/35 tests,
   `doctor` 6/6 en vivo con exit 0, JSON puro, chequeos inyectables).
3. ✅ **COMPLETADA 2026-07-07** (commit dd9c955, Cursor; verificada: round-trip
   export→rebuild en tmpdir con 8 lecciones re-embebidas y canario presente,
   cero fugas de embeddings al JSONL, DB real intacta, snapshot versionado en
   `fw/docs/export/`).
4. ✅ **COMPLETADA 2026-07-07** (commit 1aa7ee8, Cursor; verificada en vivo:
   escenario B end-to-end con tildes intactas, DB fuera del repo con slug
   propio, idempotente, `--verify` exit 0, `--json` puro; exit 2 esperado
   mientras el paso del mapa sea stub — se enchufa en la tarea 5 sustituyendo
   `formatMapStub()`; incluyó fix de parseArgs para flags booleanos).
5. ✅ **COMPLETADA 2026-07-07** (commits a0551b1 + 0c764ac, Cursor; verificada:
   61/61 tests, cliente MCP probado contra fixture y contra codebase-memory-mcp
   real (14 tools), mapa autocontenido con cero refs externas, canario presente,
   degradación con nota visible, onboard 6/6). **Desviación de layout conocida:**
   con `--root fw` el mapa no ve `<repo>/docs/DECISIONS_LOG.md` (el root de
   datos del framework es `fw/`, la docs del repo vive arriba) — workaround
   documentado: `FW_DATA_DIR=<data> fw graph-render --root <repo>`. Resolver
   root canónico del framework = decisión pendiente de Justin.
6. ✅ **COMPLETADA 2026-07-07** (commit a80f748, Cursor + fix del orquestador;
   verificada en vivo: cita la lección SSE con contexto inyectado, eval_count
   4-24 (think:false llegando), [revisar en T2] correcto en dominio crítico,
   no-boost confirmado contra la DB (peso intacto tras consulta — HYBRIS H5
   protegida). Review registrada: flags booleanos consumían el positional
   siguiente (`icaro --json "pregunta"` fallaba) — corregido con BOOLEAN_FLAGS
   y separador `--` en parseArgs. Muestra H4 iniciada (5/7).
7. **`fw prod-unlock`** — doble confirmación para producción. Spec: `SPEC_SECURITY.md` §4.
8. **Captura automática de tokens/costo** desde transcripts de Claude Code.
   Spec: `SPEC_DATA_LAYER.md` §6.
9. **`fw sleep`** (ciclo nocturno vía Task Scheduler), `fw tier-report`,
   `fw providers refresh`. Specs: `SPEC_DATA_LAYER.md` §4, `SPEC_MODEL_ROUTING.md` §3-4.

## Reglas para trabajar en este repo (vinculantes)

- **`docs/DECISIONS_LOG.md` de este repo es vinculante** — 7 decisiones CERRADAS
  (cero deps, Windows-first, fw.db único store, estructura modular, defaults+
  overrides, think:false, evidencia para cambiar parámetros). Leerlo antes de
  tocar código.
- **Las specs son la fuente de verdad del diseño.** Si al implementar descubres
  que una spec está mal o incompleta: NO improvises — anota el conflicto en la
  spec (sección "Desviaciones encontradas") y decide con Justin. Si crees que un
  umbral está mal: hipótesis en `HYBRIS.md`, no un cambio silencioso.
- **Verificación mecánica antes de cada commit:** `node --check` de cada archivo
  tocado + `node --test fw/test/*.test.mjs` (glob explícito — en Node 24/Windows la forma con directorio falla) en verde + correr el comando nuevo en vivo +
  greps de confirmación. "Se ve bien" no cuenta.
- **Cero dependencias en `fw/`** — solo Node stdlib (`node:sqlite`, `fetch`,
  `child_process`, `node:test`). Decisión CERRADA [ARCH-02].
- **Contrato del CLI** (`docs/SPEC_CLI_CONTRACT.md`): todo comando soporta
  `--json` y `--root`, exit codes estables (0/1/2/3/4), parámetros solo desde
  `defaults.json`+overrides — nunca números mágicos inline.
- **Scripts `.ps1` en ASCII puro** en su propio código (PowerShell 5.1 corrompe
  UTF-8 sin BOM al parsear) — el contenido generado sí va en español correcto
  con `-Encoding UTF8` explícito. Bug real encontrado 2026-07-07.
- **Español UTF-8 en todo lo demás** — jamás corromper tildes/ñ.
- **Un commit por unidad verificable**, mensaje descriptivo de qué y por qué.
- Deudas del workspace (fuera de este repo, no bloquean): fuente de `engram.exe`
  sin versionar; AGENTS.md desviados en Aiva/Engram/NexoPos pendientes de
  regenerar con `sync-agents.ps1`.

## Cómo verificar que tu entorno sirve

```
node --version                     # >= 22.5 (idealmente 24)
node fw/fw.mjs status --root fw    # debe listar 8 lecciones
node --test fw/test/*.test.mjs     # 19/19 en verde
curl http://localhost:11434/api/tags   # Ollama con embeddinggemma y gemma4:e2b
```
