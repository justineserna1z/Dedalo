# HANDOFF — Estado del proyecto y cómo continuar

> Actualizado: 2026-07-07. Escrito para que cualquier agente (Cursor, Codex,
> Claude Code, humano) pueda continuar sin contexto previo. Repo:
> https://github.com/andrewcorpdesing-coder/Dedalo
>
> **BACKLOG v1 COMPLETO: 10/10 tareas.** Dédalo pasa de "en construcción" a
> "en piloto". Ver "Qué sigue" al final — no es más CLI, es usarlo en Engram.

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
cetro status                   # comando global (C:\Users\justi\bin\cetro[.cmd]);
                                # dentro del propio repo de Dédalo también sirve
                                # `node fw/fw.mjs status`
node --test fw/test/*.test.mjs # 100/100 en verde
curl http://localhost:11434/api/tags   # Ollama con embeddinggemma y gemma4:e2b
```

## Comando global: `cetro`

[ARCH-05] Decisión 2026-07-07: `fw` (el nombre obvio) **colisiona con un
alias nativo de PowerShell** (`Format-Wide`) — `fw status` no hacía nada,
silenciosamente. El comando invocable globalmente es **`cetro`** (ya
nombrado así en `ARCHITECTURE.md` §Naming), instalado como
`C:\Users\justi\bin\cetro.cmd` (Windows) + `C:\Users\justi\bin\cetro`
(bash, shebang) — ese directorio se agregó al PATH de usuario de Windows
(no estaba, solo lo tenía Git Bash por convención propia de MSYS). Funciona
desde CUALQUIER carpeta, sin rutas relativas — soluciona además un bug
latente real: la plantilla anterior usaba `node ../../Dedalo/fw/fw.mjs`,
que se rompe en cualquier proyecto que no esté a exactamente 2 niveles de
`Desktop/` (ej. `Sistemas/Automaticos/HDV`, a 3 niveles).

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

Gaps reales para onboarding de equipo, en orden de ejecución:

1. **`scripts/install.ps1` no existe.** Los shims de `cetro` en
   `~/bin/cetro.cmd`/`cetro` tienen la ruta a Dédalo **hardcodeada a la
   máquina de Justin** (bug real, encontrado en la investigación del
   `.exe`) — ni compartiendo el archivo funcionaría en otra máquina sin
   editarlo a mano. El instalador debe: detectar/recibir la ruta del clon
   de Dédalo, generar los shims con esa ruta resuelta, agregar
   `~/bin` al PATH de usuario si falta, verificar Node ≥22.5, y correr
   `cetro status` como smoke test. Debe ser seguro de re-correr
   (idempotente) — se usa para dogfooding en la propia máquina de Justin
   antes de dárselo a nadie más.
2. **La memoria de equipo nunca se ejerció de verdad.** El mecanismo
   (`fw export` → `docs/export/*.jsonl` versionado en git → `fw rebuild`
   en la máquina del compañero) está diseñado (`SPEC_DATA_LAYER.md` §5)
   pero **NexoContable nunca tuvo un export commiteado** — las 9 lecciones
   de hoy solo viven en el `%LOCALAPPDATA%` de Justin. Sin esto, "memoria
   compartida" es una promesa de diseño, no un hecho verificado.
3. **`fw onboard` nunca lo vivió un humano** — solo lo corrí yo, como
   agente. Necesita una corrida real por un compañero de Justin, sin guía,
   para encontrar fricciones de UX que un agente no ve.
4. **Credenciales por persona sin documentar.** Cada compañero que corra
   loops necesita sus propias keys de proveedor (nadie más tiene la de
   Kimi de Justin) — falta esto explícito en el mensaje de onboarding.
5. **Windows-only, sin verificar en otra plataforma** — bajo impacto si
   todo el equipo está en Windows; gap real si no.
6. `.exe` firmado — solo si el equipo crece lo suficiente para justificar
   un certificado Authenticode. No es el cuello de botella hoy (`[ARCH-06]`).
