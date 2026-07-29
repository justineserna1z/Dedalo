# Spec AUDIT-01 — Remediación de auditoría adversarial (Fases 0–3)

**Sprint:** Dedalo OSS v0.1
**Tarea:** AUDIT-01
**Estimado:** 21–27 h (F0 2h · F1 8h · F2 5–7h · F3 6–10h)
**Depende de:** nada (F0 desbloquea al resto)
**Estado:** PENDIENTE
**Prioridad:** P0

---

## 1. OBJETIVO

Cerrar los hallazgos de la auditoría adversarial del 2026-07-29 que (a) impiden
verificar el proyecto, (b) corrompen datos en silencio, (c) hacen falsa una
promesa central de la documentación, y (d) dejan el instrumento de medición sin
capacidad de medir.

**No** es un refactor ni una feature nueva: cada entregable corresponde a un
hallazgo con evidencia reproducible citada en §2.

---

## 2. CONTEXTO — Evidencia de cada hallazgo

Toda afirmación de esta sección fue reproducida el 2026-07-29 en Node v24.14.0,
Windows 11. Los comandos están en §6 para re-verificar.

| ID | Hallazgo | Evidencia |
|---|---|---|
| H-1 | `parseArgs` convierte en `true` todo valor de flag que empiece con `--` | `fw/fw.mjs:36`. `cetro handoff --next "--revisar X"` → `{"ok":true,...,"next":true}`, `HANDOFF_SESSION.md` escribe `## Próximo paso\ntrue`, exit 2 (código que `SPEC_HANDOFF.md:109` define como benigno) |
| H-2 | El fallback FTS5 no existe; es `LIKE` de la **primera palabra** | `fw/lib/lessons.mjs:43-44`; `fw/lib/db.mjs:112-127` no crea tabla virtual; `grep -rni "fts" fw/` → 2 comentarios, 0 SQL. Con la lección *"PowerShell 5.1 corrompe tildes…"* cargada, `lessons-search "problema con tildes en powershell"` → `{"results":[]}` |
| H-3 | 2 de 3 comandos de test documentados están rotos | `cd fw && node --test` → cuelga (exit 124, fixture `fake-mcp-server.mjs` levantado como test). `node --test fw/test/` y `node --test fw/test` → 1 test / 0 pass / exit 1 (rojo falso). Solo `node --test fw/test/*.test.mjs` funciona (123 pass) y depende de expansión de glob del shell |
| H-4 | `parseArgs` no tiene un solo test; el seam CLI↔lib está sin cubrir | `grep -rn "parseArgs" fw/` → solo definición y uso. 19 archivos / 123 tests / 326 asserts; 1 solo test invoca el CLI real (`handoff.test.mjs:187`) |
| H-5 | Dos tests no prueban lo que dicen | `lessons.test.mjs:20` — `assert.ok(exitCode === 0 \|\| exitCode === 2)` pasa en ambos caminos. `lessons.test.mjs:60-70` — único test de búsqueda degradada, corre con **DB vacía**: la rama `LIKE` nunca se ejecuta con datos (por eso H-2 no se detectó) |
| H-6 | Dimensiones desalineadas → `NaN` silencioso | `fw/lib/embed.mjs:27` itera sobre `a.length` sin mirar `b.length`; `cosine(256d,128d) = NaN`; `lessons.mjs:38` filtra `score > min` y `NaN > 0.15` es `false` → descarta todo con exit 0 y `(sin lecciones relevantes)` |
| H-7 | Telemetría de costos: 0 datos en toda la vida del proyecto | `grep -c '"costo_usd":null' docs/export/tasks.jsonl` → 30 de 30; ídem `tokens_in`. Commit `0907e92` (2026-07-07). No documentado como pendiente en ningún archivo del repo |
| H-8 | `tier-report` no puede disparar: 100% de aprobación en las 8 celdas | `cetro tier-report` sobre la memoria real: todas las celdas 100%, incluida la única con n≥10. `defaults.json` exige `approval_underprovisioned: 0.60`. Causa: quien ejecuta la tarea escribe también `--resultado aprobado` |
| H-9 | Conteos de tests contradictorios en 3 documentos | `CONTRAST_MATRIX.md:3` (100/100), `BRIEF_ANIMA_OSS.md:25` (100/100), `STATUS.md` (110/110). Real: 123 pass |
| H-10 | Sin CI, sin `package.json`, sin tags | `ls .github` → no existe; `git tag` → vacío pese a `VERSION: 0.1.0` |
| H-11 | Trabajo sin commitear y STATUS desfasado | `git status`: `M docs/HAPPY_PATH.md`, `M docs/export/*.jsonl`. `STATUS.md` dice "actualizado 2026-07-19" y lista TKT-148 pendiente; HAPPY_PATH ya registra la corrida 8/8 del 2026-07-28 |

**Hecho verificado que habilita F2:** FTS5 **sí** está disponible en `node:sqlite`.
El DDL exacto de `SPEC_DATA_LAYER.md:67` compila, y la consulta que hoy devuelve
vacío devuelve el resultado correcto:

```
FTS5 DISPONIBLE. match "tildes OR powershell" -> [{"text":"PowerShell 5.1 corrompe tildes…"}]
consulta que hoy da 0 resultados -> 1 resultado(s)
```

**Documentos a leer antes de codear:**

| Documento | Sección | Qué buscar |
|---|---|---|
| `docs/SPEC_CLI_CONTRACT.md` | §4 exit codes, §5 flags | Contrato que H-1 viola; hay que extenderlo, no romperlo |
| `docs/SPEC_DATA_LAYER.md` | §3 (línea 67), §4 | El DDL de FTS5 ya está especificado desde el día 1 — el código quedó atrás |
| `docs/SPEC_HANDOFF.md` | §Contratos (línea 108-128) | Tabla de exit codes de handoff; H-1 la deja indistinguible |
| `docs/DECISIONS_LOG.md` | `[ARCH-02]`, `[DATA-03]`, `[PROCESS-03]` | Cero deps; defaults solo con evidencia ≥10 casos |

---

## 3. ENTREGABLES

**Crear:**
```
package.json                              # raíz, sin dependencies
.github/workflows/test.yml                # CI Windows, Node 22.5 y 24
fw/fixtures/fake-mcp-server.mjs           # movido desde fw/test/fixtures/
fw/test-utils/helpers.mjs                 # movido desde fw/test/ — Node tambien lo autodescubria
fw/test/parseargs.test.mjs                # tests del seam CLI (H-4)
```

**Modificar:**
```
fw/fw.mjs                                 # F1.1 guardas + --key=value + comando tras flags
fw/lib/handoff.mjs                        # F1.1 guarda de --next (typeof, no truthy)
fw/lib/db.mjs                             # F1.3 columnas embed_model/embed_dims; F2.1 lessons_fts + triggers
fw/lib/embed.mjs                          # F1.3 cosine devuelve null si dims != dims
fw/lib/lessons.mjs                        # F1.3 conteo de descartadas; F2.1 MATCH/bm25 en vez de LIKE
fw/lib/doctor.mjs                         # F1.3 chequeo dims/modelo almacenado vs actual
fw/lib/export.mjs                         # F2.1 reconstruir lessons_fts tras rebuild
fw/lib/sleep.mjs                          # F2.1 reconstruir lessons_fts tras dedup/decay
fw/lib/telemetry.mjs                      # F3.1 captura de tokens; F3.2 origen del resultado
fw/lib/tier-report.mjs                    # F3.2 separar n_auto de n_revisado
fw/test/lessons.test.mjs                  # F1.2 arreglar los dos tests débiles (H-5)
fw/test/mcp-client.test.mjs               # F0.1 nueva ruta del fixture
fw/test/graph.test.mjs                    # F0.1 nueva ruta del fixture (referencia no prevista en v1 de este spec)
fw/test/*.test.mjs                        # F0.1 import de helpers -> ../test-utils/
.claude/settings.json                     # F3.1 hook task-start/task-close
docs/SPEC_CLI_CONTRACT.md                 # F1.1 documentar --key=value y el nuevo usage_error
docs/SPEC_HANDOFF.md                      # F1.1 exit 1 cuando --next no es string
docs/CONTRAST_MATRIX.md                   # F2.2 quitar 100/100; corregir fila lessons-search; registrar el fallo del propio mecanismo
docs/BRIEF_ANIMA_OSS.md                   # F2.2 quitar 100/100
docs/STATUS.md                            # F0.4 sincronizar con la realidad + quitar 110/110
docs/specs/OSS-02-happy-path-clean-machine.md  # F2.2 §4 propaga el claim FTS5
```

---

## 4. CONTRATOS

### FASE 0 — Restaurar el ciclo de verificación

**F0.1 · Sacar el fixture del directorio de tests**

`git mv fw/test/fixtures/fake-mcp-server.mjs fw/fixtures/`; actualizar la ruta
en `fw/test/mcp-client.test.mjs`.

> **Por qué mover y no cambiar el comando:** Node descubre como test *cualquier*
> archivo dentro de un directorio llamado `test`, sin importar su nombre. Mientras
> el fixture viva ahí, todo comando basado en directorio queda envenenado. Y el
> autodiscovery es lo único shell-agnóstico: el glob `fw/test/*.test.mjs` no se
> expande en `cmd.exe`, donde corren los npm scripts en Windows.

| Comando | Antes | Después (contrato) |
|---|---|---|
| `node --test` (desde raíz) | 125 tests, 124 pass, **exit 124 (cuelgue)** | 123 tests, 0 fail, exit 0, < 60 s |
| `npm test` | no existe | exit 0 en PowerShell **y** en `cmd.exe` |

**Invariante permanente de F0.1:** `fw/test/` contiene **únicamente** archivos
`*.test.mjs`. Todo lo demás (fixtures, helpers, utilidades) vive fuera. Node
autodescubre como test cualquier archivo dentro de un directorio llamado `test`,
así que cualquier no-test que se agregue ahí reintroduce H-3. Al ejecutar F0 se
encontraron **dos** violaciones, no una: el fixture MCP (bloqueante, causaba el
cuelgue) y `helpers.mjs` (inofensivo hoy — 0 llamadas a `test()` — pero inflaba
el conteo a 124 y es una bomba de tiempo). Verificación:
`ls fw/test/ | grep -v '\.test\.mjs$'` → vacío.

**F0.2 · `package.json` en la raíz**

```json
{ "name": "dedalo", "private": true, "version": "0.1.0", "type": "module",
  "engines": { "node": ">=22.5" }, "scripts": { "test": "node --test" } }
```

Sin `dependencies` ni `devDependencies` — no viola `[ARCH-02]` (cero deps).

**F0.3 · CI**

`.github/workflows/test.yml`: `windows-latest`, matriz Node `22.5` y `24`,
`npm test`. **Sin Ollama en el runner** — fuerza a que el camino degradado (el
que hoy nadie prueba, ver H-5) esté verde.

**F0.4 · Commitear WIP y sincronizar STATUS**

Commitear `docs/HAPPY_PATH.md` y `docs/export/*.jsonl`; `STATUS.md` refleja la
corrida 8/8 del 2026-07-28 y el estado real de TKT-148.

---

### FASE 1 — Detener la corrupción silenciosa

**F1.1 · Guardas de flags de valor + `--key=value`**

Tres cambios en `fw/fw.mjs:29-47`, en orden de valor decreciente:

1. **Validación (lo que importa).** Todo flag que espera string debe validarse
   con `typeof flags.X === 'string'`, no con truthiness. `handoff.mjs:101` usa
   hoy `if (!flags.auto && !flags.next)` — `true` es truthy y pasa.
   Flags afectados: `next`, `plan`, `nota`, `ticket`, `editor`, `kind`,
   `source`, `task`, `tipo`, `clase`, `modelo`, `resultado`, `archivos`,
   `reason`, `ttl`, `severidad`, `categoria`, `root`, `telemetry`.
2. **`--key=value`** en el parser (hoy `slice(2)` produce la clave `next=hola`).
   Es el escape hatch que hace accionable el mensaje del punto 1.
3. **Flags antes del comando**: tomar el primer posicional como comando
   (hoy `node fw.mjs --json status` → `comando desconocido: --json`).

| Invocación | Contrato |
|---|---|
| `cetro handoff --next "--revisar X"` | exit **1**, `code: usage_error`, mensaje que sugiere `--next=…`; **no** escribe `session.json` ni `HANDOFF_SESSION.md` |
| `cetro handoff --next="--revisar X"` | exit 0/2, `session.next === "--revisar X"` |
| `cetro lesson-add --kind pattern "--force nunca en prod"` | la lección se guarda con el texto completo |
| `cetro --json status` | JSON válido en stdout, exit 0 |
| `cetro handoff --next "trabajo normal"` | sin cambios respecto a hoy (no regresión) |

> **Por qué el punto 1 primero:** convierte corrupción silenciosa en error
> ruidoso — 80% del valor con 20% del riesgo de regresión. La lista
> `BOOLEAN_FLAGS` de `fw.mjs:27` es una denylist por omisión: cada flag nuevo
> que alguien olvide clasificar hereda el bug. La guarda rompe esa herencia.

**F1.2 · Tests del seam + arreglar los dos tests débiles**

- Exportar `parseArgs` y escribir tests table-driven: valores con `--`, con `=`,
  booleanos seguidos de posicionales, `--` como separador, flag antes del
  comando, texto de lección que empieza con `--`.
- `lessons.test.mjs:20` → dos tests separados (Ollama forzado on/off), cada uno
  con su assert exacto.
- `lessons.test.mjs:60-70` → insertar ≥3 lecciones y assertar qué recupera y qué
  no. **Este test es prerequisito de F2.1**: es el que habría detectado H-2.

**F1.3 · Guardar `model` y `dims` junto al embedding**

- Columnas `embed_model TEXT`, `embed_dims INTEGER` en `lessons`, por el patrón
  idempotente de `migrateTasksSchema` (`db.mjs:133-139`).
- `cosine(a,b)` devuelve `null` si `a.length !== b.length` (nunca `NaN`).
- `lessonsSearch` cuenta las descartadas por incompatibilidad y devuelve
  **exit 2** con mensaje explícito (hoy: exit 0 y `(sin lecciones relevantes)`).
- `doctor`: chequeo nuevo comparando dims/modelo almacenados vs `params.embed`.

> **Por qué:** es el peor modo de fallo posible en un sistema de memoria —
> "cambiaste el modelo y perdiste el acceso a todo" es indistinguible de
> "no hay nada que recordar". El fix no es el guard (2 líneas): es **poder
> detectarlo**, y eso exige saber con qué modelo se generó cada vector.

---

### FASE 2 — Cerrar la brecha docs↔código del núcleo

**F2.1 · Implementar FTS5**

- `CREATE VIRTUAL TABLE lessons_fts USING fts5(text, content=lessons,
  content_rowid=id, tokenize='unicode61 remove_diacritics 2')` — el DDL de
  `SPEC_DATA_LAYER.md:67` más el tokenizador que hace que "tildes" matchee
  aunque el texto traiga acentos.
- Triggers de sincronización en INSERT/UPDATE/DELETE sobre `lessons`.
- Poblado inicial para las lecciones ya existentes:
  `INSERT INTO lessons_fts(lessons_fts) VALUES('rebuild')` (verificado).
- Reconstrucción tras las escrituras masivas de `rebuild` y `sleep`.
- Búsqueda degradada: `MATCH` con los términos unidos por `OR`, ranking
  `bm25()` multiplicado por `MAX(weight, floor)` para preservar la semántica
  de ponderación que ya usa el camino con embeddings.

| Caso (sin Ollama) | Contrato |
|---|---|
| lección *"PowerShell 5.1 corrompe tildes al parsear .ps1…"* cargada, query `"problema con tildes en powershell"` | devuelve esa lección (hoy: `{"results":[]}`) |
| query sin ningún término coincidente | `(sin lecciones relevantes)`, exit 2 |
| tras `cetro rebuild --force` | la búsqueda FTS sigue devolviendo resultados |

> **Por qué implementar y no corregir los 5 documentos:** la plataforma lo
> soporta (verificado) y resuelve el caso que hoy falla. La alternativa honesta
> —escribir en README *"sin Ollama la búsqueda hace LIKE de la primera palabra
> de tu consulta"*— hace el producto indefendible frente a `grep`, y Ollama está
> listado como **opcional** en README, GETTING_STARTED y HAPPY_PATH. Con FTS5,
> "opcional" pasa a ser cierto y la promesa deja de ser falsa sin tocar los docs.

**F2.2 · Una sola fuente para el conteo de tests**

Eliminar los números hardcodeados de `CONTRAST_MATRIX.md:3`,
`BRIEF_ANIMA_OSS.md:25` y `STATUS.md`; reemplazar por el badge de CI de F0.3.
Corregir la fila `lesson-add / lessons-search` de la matriz (hoy **COVERED**
con la promesa FTS5 incumplida) y `OSS-02 §4`, que propaga el mismo claim.

Registrar en `CONTRAST_MATRIX.md` una nota de que **el propio mecanismo de
auto-auditoría no detectó su gap** — es el dato que obliga a tratar las ~30
filas COVERED como autoevaluación hasta que CI las respalde.

---

### FASE 3 — Arreglar el instrumento de medición

**F3.1 · Cablear la telemetría de costos al hook**

Decisión tomada: **cablear**, no borrar. El hook `Stop` de
`.claude/settings.json` ya ejecuta `cetro handoff --auto`; el mismo mecanismo
dispara `task-start`/`task-close`. La causa raíz ya está diagnosticada (el
ritual `task-start` nunca se ejecutó, más desajuste de slug entre proyectos):
el trabajo es plomería, no investigación.

| Contrato |
|---|
| Tras 5 tareas cerradas vía hook, ≥1 fila de `tasks` con `tokens_in IS NOT NULL` |
| `cetro task-close` sin transcript disponible sigue devolviendo exit 0 con el mensaje actual (degradación, no fallo) |

> **Por qué no borrarla:** sin datos de costo, la propuesta de valor *"medís
> avance, no sensación"* no tiene sustento. Y una feature construida, testeada,
> documentada y con 0% de rendimiento no es neutra: hace que `tier-report`
> **parezca** tener datos de costo cuando no los tiene.

**F3.2 · Separar quien ejecuta de quien evalúa**

`tier-report` calcula hoy la aprobación desde `tasks.resultado`, que escribe
quien ejecutó la tarea. Cambiarlo para computar contra la tabla `reviews` —que
**ya existe** (`db.mjs:118`) y ya tiene comando (`review-add`)— y reportar por
separado:

```
cursor-agent × feature: n=11 (n_revisado=3), aprobación autorreportada 100%,
  aprobación revisada 67% — sin evidencia suficiente para sugerir (n_revisado < 10)
```

Las sugerencias de tier se emiten **solo** con `n_revisado >= min_cases_param_change`.

> **Por qué es el ítem más importante del spec aunque no sea un bug:** las 8
> celdas dan 100% y el motor es matemáticamente incapaz de sugerir nada. Un
> instrumento cuyo output es constante no está midiendo, y toda la capa de
> regulación (tiering, F, backpressure, `HYBRIS.md`, `[PROCESS-03]`) opera sobre
> ese número.

---

## 5. RESTRICCIONES — Scope negativo

**No tocar en esta tarea:**

- **Dependencias npm en `fw/`** — `[ARCH-02]`. El `package.json` de F0.2 va sin
  `dependencies`.
- **Valores de `defaults.json`** — `[DATA-03]` / `[PROCESS-03]` exigen entrada en
  `DECISIONS_LOG.md` con ≥10 casos de evidencia. F3.2 cambia *contra qué* se
  compara `approval_underprovisioned`, no su valor.
- **Portabilidad macOS/Linux** — `[ARCH-01]` Windows-first sigue vigente.
- **Búsqueda full-scan O(n) y dedup O(n²)** — irrelevante con 11 lecciones;
  optimizarlo ahora es trabajar sobre un problema que solo existe si el proyecto
  tiene éxito primero. Reevaluar a las 1.000 lecciones.
- **`pickSurvivor` (`sleep.mjs:41-45`)** — se probó la hipótesis de que
  sacrificara un `constraint` frente a un `pattern` y **no se sostiene**: el
  score mínimo de un constraint (0.45×0.45) supera al máximo de un pattern
  (2.0×0.1). No es un bug.
- **`graph.mjs`, `icaro.mjs`, `mcp-server.mjs`, `providers.mjs`** — sin
  hallazgos que justifiquen tocarlos.
- **Superficie de ejecución de procesos** — todos los `execFile`/`spawn` usan
  arrays de argumentos, sin `shell: true`. No hay nada que arreglar.

**Fuera de scope, en backlog explícito (Fases 4–5 de la ruta):**

| Ítem | Por qué queda fuera |
|---|---|
| `sleep`: log del texto de la lección antes del `DELETE` | Riesgo residual real, pero no bloquea la verificabilidad |
| Bind de `use_boost`/`weight_max` en `lessons.mjs:49` | Severidad baja (frontera local); 10 min, va con la higiene |
| `install.ps1`: PATH por elementos en vez de substring | Falla de instalación con exit 0; cosmético frente a F0–F3 |
| `SECURITY.md`, `CONTRIBUTING.md`, tag `v0.1.0` | Higiene OSS: sin F0–F2 es maquillaje |
| Experimento de validación de premisa (11 lecciones en 3 semanas) | Requiere F1 y F2 cerradas — son los dos candidatos falsables |

---

## 6. VERIFICACIÓN MECÁNICA

```powershell
# F0 — el comando canónico existe, es verde y no depende del shell
npm test                          # exit 0, 0 fail, < 60 s
node --test                       # idem (autodiscovery, cualquier shell)
# CI verde en windows-latest, Node 22.5 y 24, sin Ollama instalado

# F1.1 — H-1 cerrado
cetro handoff --next "--revisar X" --json     # exit 1, code usage_error
Test-Path HANDOFF_SESSION.md                  # False (no escribió nada)
cetro handoff --next="--revisar X" --json     # exit 0/2, next == "--revisar X"
cetro --json status                           # JSON válido, exit 0

# F1.3 — H-6 cerrado
# con FW_EMBED_DIMS distinto al almacenado:
cetro lessons-search "algo" --json            # exit 2 + conteo de descartadas
cetro doctor --json                           # check de dims en warn, no silencioso

# F2.1 — H-2 cerrado (sin Ollama corriendo)
cetro lesson-add --kind constraint "PowerShell 5.1 corrompe tildes al parsear .ps1 en UTF-8 sin BOM"
cetro lessons-search "problema con tildes en powershell" --json   # devuelve la lección

# F2.2 — H-9 cerrado
Select-String -Path docs\CONTRAST_MATRIX.md,docs\BRIEF_ANIMA_OSS.md,docs\STATUS.md `
  -Pattern '100/100|110/110'                  # 0 matches

# F3 — H-7 y H-8
cetro status --json                           # ≥1 tarea con tokens_in != null
cetro tier-report                             # muestra n_revisado por celda
```

---

## 7. CRITERIO DE HECHO — Gates por fase

Cada gate es bloqueante para la fase siguiente.

| Fase | Gate |
|---|---|
| **F0** | Badge de CI verde en Windows, Node 22.5 y 24, sin Ollama. Hasta que ese badge exista, ninguna afirmación de "arreglado" de las fases siguientes es verificable por un tercero |
| **F1** | Ningún camino del CLI puede escribir un valor derivado de un flag mal parseado, ni descartar lecciones, sin devolver exit ≠ 0. Test de `parseArgs` en verde en CI |
| **F2** | Con Ollama apagado, la consulta de §6 devuelve la lección. Cero números de test hardcodeados en docs |
| **F3** | `tier-report` produce al menos una celda con tasa ≠ 100%. **Si tras dos semanas sigue en 100% con revisión independiente, la conclusión no es que el sistema funciona: es que la métrica sigue sin medir, y se rediseña** |

---

*Spec creado por: Justin Serna — 2026-07-29*
*Origen: auditoría adversarial del 2026-07-29 (red team técnico / escéptico / auditor OSS)*
*Revisado por: — (dejar en blanco hasta aprobación)*
