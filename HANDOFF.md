# HANDOFF — Estado del proyecto y cómo continuar

> Actualizado: 2026-07-19. Escrito para que cualquier agente (Cursor, Codex,
> Claude Code, humano) pueda continuar sin contexto previo. Repo:
> https://github.com/andrewcorpdesing-coder/Dedalo
>
> **BACKLOG CLI v1 COMPLETO: 10/10 tareas** (2026-07-07). Piloto Engram 6/6.
> **Foco actual: OSS v0.1** — ver `docs/SPEC_OSS_V01.md`, matriz
> `docs/CONTRAST_MATRIX.md`, specs `docs/specs/OSS-*.md`. El README antiguo que
> listaba doctor/onboard/… como “pendiente” estaba **desactualizado**.
>
> **Arranque agente/Anima:** leer primero `docs/BRIEF_ANIMA_OSS.md` (criterio,
> no-reabrir, orden, scorecard, tickets sugeridos).
> **Estado interno del repo** (no la landing): `docs/STATUS.md`. El `README.md`
> es superficie de adopción pública.
>
> **Continuidad de sesión en caliente:** si esta sesión se corta a mitad de
> tarea, correr `cetro handoff --next "..." [--plan "..."] [--nota "..."]
> [--ticket "..."]` antes de cerrar. El próximo agente (en cualquier editor)
> lee `HANDOFF_SESSION.md` en la raíz — ver `docs/SPEC_HANDOFF.md`.

## Qué es esto

**Dédalo** — framework personal de trabajo con agentes IA, destilado de una
auditoría completa del workspace de Justin (2026-07-06): Aiva (spec-dev), Engram
(workflow 7 etapas, INCIDENT_LOG), NexoContable, HiveMind (multi-agente, 321
tests, EXPERIMENT_LOG) y Anima (FEP/homeostasis). Leer `ARCHITECTURE.md` primero
— las 3 capas (proceso, memoria, regulación) y la convención de nombres (Ícaro,
Cetro, Trono, Hybris).

## Root canónico [ARCH-04]

El proyecto Dédalo es **el repo entero**, no `fw/`. Todos los comandos corren
desde la raíz del repo, sin `--root fw`. El repo tiene `.mcp.json` propio
(`codebase-memory-mcp`) para que `graph-render` incluya nodos de código.
`.framework/config.json` (raíz) apunta `data_dir` a la DB real.

## Estado: 10/10 tareas completadas, cada una verificada independientemente

| # | Tarea | Commit(s) | Verificación clave |
|---|---|---|---|
| 0 | Refactor modular (`fw.mjs` → dispatcher + `fw/lib/`) | 7815c7e | 19/19 tests, JSON puro |
| 1 | DBs fuera de OneDrive (`cetro migrate`) | f8493b5 | integrity_check ok, canario intacto |
| 2 | `cetro doctor` (preflight, 6 chequeos) | 2ea543f | 6/6 en vivo, exit 0 |
| 3 | `cetro export`/`rebuild` (JSONL sin embeddings) | dd9c955 | round-trip tmpdir, DB real intacta |
| 4 | `cetro onboard` (ceremonia, escenarios A/B/C, `--verify`) | 1aa7ee8 | escenario B end-to-end, tildes OK |
| 5 | Cliente MCP + `cetro graph-render` (el mapa) | a0551b1, 0c764ac | mapa autocontenido (0 refs externas), canario visible |
| — | [ARCH-04] Root = repo entero + `.mcp.json` | 15d2ab7 | mapa completo: 8 lecciones + 8 decisiones, degraded:false |
| 6 | `cetro icaro` (advisor local, gemma4:e2b) | a80f748, fd49d97 | cita lección real, think:false (eval_count 4-24), no-boost confirmado |
| 7 | `cetro prod-unlock`/`status`/`lock` | a3b0d08 | ciclo completo, `PROD_ACCESS_LOG.md` con 2 filas |
| 8 | Telemetría de costos (tokens/costo_usd) | 0907e92 | schema migrado in-place, 16→20 filas intactas, sin precios inventados |
| 9 | `cetro sleep` + `cetro tier-report` | 39bf434 | **primera corrida real por el orquestador**: 0 dedups, 8 decays respetando floors, canario sobrevive; tier-report sin sugerencias espurias (n<10) |

`fw.db` real (`%LOCALAPPDATA%\fw\fw-e5133689\fw.db`): **8 lecciones** (incluida
la firmada "Fable 5, despedida 2026-07-07" — el canario de integridad que ha
sobrevivido migrate, rebuild, sleep y 20 filas de telemetría) + **1 review**
registrada (defecto de `parseArgs` encontrado en verificación independiente).

## Hallazgos de las verificaciones independientes (por qué el patrón importa)

Dos defectos reales que el reporte del ejecutor no mencionó y la verificación sí
encontró — la razón de ser del patrón "revisor ≠ implementador" (HiveMind H2):

1. **Flags booleanos consumían el positional siguiente**: `icaro --json
   "pregunta"` fallaba con "pregunta requerida". Fix: `BOOLEAN_FLAGS` +
   separador `--` en `parseArgs` (fw.mjs). Registrado como review en `fw.db`.
2. **Desviación de layout root-fw vs docs-repo** (tarea 5): resuelta con
   [ARCH-04], decisión de Justin, no improvisada por el ejecutor.

## HYBRIS — estado de las hipótesis

- **H4** (Ícaro mantiene exactitud con think:false): n=7, 5 aciertos. Una
  falla real anotada (clasificación con etiqueta cerrada → respondió texto
  libre). Seguir muestreando hasta n=20.
- **H5** (use_boost infla scores de verificación): confirmada como diseño
  correcto — `lessons_used` de Ícaro usa `noBoost:true`, verificado contra la
  DB (peso idéntico antes/después de una consulta de Ícaro).
- H1, H2, H3: sin datos aún — requieren uso real sostenido (el piloto).

## Reglas para trabajar en este repo (vinculantes)

- **`docs/DECISIONS_LOG.md`** — 8 decisiones CERRADAS (cero deps, Windows-first,
  fw.db único store, estructura modular, defaults+overrides, think:false,
  evidencia para cambiar parámetros, root=repo). Leerlo antes de tocar código.
- **Las specs son la fuente de verdad del diseño.** Ambigüedad → anotar y
  preguntar, no improvisar. Umbral dudoso → hipótesis en `HYBRIS.md`.
- **Verificación mecánica antes de cada commit:** `node --check` de cada
  archivo tocado + `node --test fw/test/*.test.mjs` en verde + comando nuevo
  en vivo + greps de confirmación.
- **Cero dependencias en `fw/`** [ARCH-02] — solo Node stdlib.
- **Contrato del CLI** (`docs/SPEC_CLI_CONTRACT.md`): `--json`, `--root`, exit
  codes 0/1/2/3/4, parámetros solo desde `defaults.json`+overrides.
- **Scripts `.ps1` en ASCII puro** en su propio código.
- **Español UTF-8** en todo — jamás corromper tildes/ñ.
- **`cetro sleep` modifica datos (dedup/decay)** — SIEMPRE `--dry-run` primero;
  la primera corrida real de cualquier cambio a `sleep.mjs` la hace el
  orquestador, con export/backup previo.
- Deudas del workspace (fuera de este repo): fuente de `engram.exe` sin
  versionar; AGENTS.md desviados en Aiva/Engram/NexoPos.

## Cómo verificar que tu entorno sirve

```
node --version                 # >= 22.5 (idealmente 24)
cetro status                   # tras scripts/install.ps1 (%USERPROFILE%\bin en PATH);
                                # dentro del propio repo también sirve
                                # `node fw/fw.mjs status`
node --test fw/test/*.test.mjs # 100/100 en verde
curl http://localhost:11434/api/tags   # Ollama con embeddinggemma y gemma4:e2b
```

## Comando global: `cetro`

[ARCH-05] Decisión 2026-07-07: `fw` (el nombre obvio) **colisiona con un
alias nativo de PowerShell** (`Format-Wide`) — `fw status` no hacía nada,
silenciosamente. El comando invocable globalmente es **`cetro`** (ya
nombrado así en `ARCHITECTURE.md` §Naming). `scripts/install.ps1` genera
`%USERPROFILE%\bin\cetro.cmd` (Windows) + `cetro` (bash, shebang) apuntando
a **este** clon (ruta resuelta al instalar, no hardcodeada a una máquina) y
agrega ese `bin` al PATH de usuario si falta. Funciona desde CUALQUIER
carpeta, sin rutas relativas — soluciona un bug latente real: la plantilla
anterior usaba `node ../../Dedalo/fw/fw.mjs`, que se rompe en cualquier
proyecto que no esté a exactamente 2 niveles de `Desktop/` (ej.
`Sistemas/Automaticos/HDV`, a 3 niveles).

## Estado 2026-07-08 (segunda sesión) — resumen de lo ya validado

Piloto de validación cruzada (3 editores) completado en Engram — 6/6
criterios (`ADOPTION.md` Fase B CERRADA). Loop orquestador-worker real
ejecutado y mergeado en NexoContable (39 `any` eliminados, `HYBRIS.md`).
`prices_per_M_usd` de `fw/models.json` ya tiene nvidia/Google/Moonshot
verificados (`[DATA-04]`). `cetro-fw-sleep` registrada en Task Scheduler
(4am diario, confirmada activa). 5 deudas históricas cerradas, incluida
`engram.exe` (era software de terceros mal diagnosticado — ver HYBRIS).

## Qué sigue — de "funciona para Justin" a "el equipo lo usa"

Investigado y **descartado** [ARCH-06]: distribuir `cetro` como `.exe`
compilado (Node SEA) — rompe la firma Authenticode, mismo riesgo de
bloqueo por Application Control que ya mordió a `engram.exe`. `fw.mjs`
interpretado por Node sigue siendo el modelo de distribución.

## Estado 2026-07-19 — hacia OSS v0.1

`scripts/install.ps1` **ya existe** (idempotente; cierra el gap #1 histórico
de abajo). Tests 100/100. Gaps que quedan son de **publicación**, no de CLI:

1. **LICENSE + boundary Memphigram** — OSS-01.
2. ~~**Happy path**~~ → **CERRADO** (OSS-02 / TKT-142): `docs/HAPPY_PATH.md` +
   smoke 8/8 en máquina autor; falta solo repetición en VM/usuario ajeno.
3. ~~**Docs truth**~~ → **CERRADO** (OSS-03 / TKT-145).
4. ~~**Sanitizar paths**~~ → **CERRADO** (OSS-04 / TKT-143).
5. ~~**Proyecto + sprint Memphigram**~~ → **CERRADO** (Dedalo + sprint OSS v0.1).
6. ~~**providers refresh + fw mcp**~~ → **CERRADO** (OSS-05 / TKT-144).

### Gaps históricos de onboarding de equipo (contexto 2026-07-08)

1. ~~**`scripts/install.ps1` no existe.**~~ → **CERRADO** (archivo en repo).
2. **Memoria de equipo vía export/rebuild** — mecanismo verificado en DB
   temporal (lección id 10); falta ritual sostenido en proyectos consumidores.
3. **`fw onboard` por un humano no-agente** — sigue pendiente como UX.
4. **Credenciales por persona** — documentar en onboarding de equipo (no bloquea
   OSS del CLI local).
5. **Windows-only** — [ARCH-01]; fuera de v0.1 OSS.
6. `.exe` firmado — descartado [ARCH-06].

**Roadmap, sin priorizar aún — empaquetado npm** (2026-07-08, investigación
curiosidad-driven, no una tarea): probé `npm link` con `bin` relativo en un
`package.json` puesto directo en `fw/` — genera los 3 shims (`cmd`/bash/`.ps1`)
automáticamente, correcto en ambas terminales, sin código nuestro, y resuelve
la ruta en runtime (`%~dp0`) en vez de hardcodearla como hace `install.ps1`.
Multiplataforma gratis (symlink+shebang en Mac/Linux). NO probé el escenario
real de equipo (`npm install -g` desde GitHub) porque `fw.mjs` vive en
`fw/`, no en la raíz — exigiría mover/duplicar un `package.json` a la raíz
del repo. Mismo perfil de confianza que `[ARCH-06]` (sigue siendo Node
interpretando `.mjs`, no resuelve firma/Application Control). Vale la pena
revisitar solo si se decide publicar `cetro` como paquete real (privado o
público); hoy `install.ps1` (Gap 1, ya cerrado) cubre el caso de uso.
Artefactos de la prueba (`fw/package.json`, link global `cetro-test`)
limpiados, no quedaron en el repo.
