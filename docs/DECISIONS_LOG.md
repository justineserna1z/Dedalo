# DECISIONS LOG — Dédalo

> El framework se gobierna a sí mismo. Cada decisión CERRADA es vinculante para
> cualquier agente que trabaje en este repo (Cursor, Codex, Claude Code, humano).
> Append-only; reabrir exige entrada REVISADO autorizada solo por Justin.
> Áreas: `ARCH` | `DATA` | `PROCESS` | `INFRA` | `LEGAL` | `PRODUCT`

---

### [PRODUCT-02] Mantener «Dédalo» + disclaimer frente a dedalo.dev

**Fecha:** 2026-07-20 · **Estado:** CERRADA · **Área:** PRODUCT
**Ticket:** TKT-151 (ADOPT-06)

**Contexto:** Colisión de nombre con https://dedalo.dev/ — CMS OSS de patrimonio
cultural (Render / renderpci/dedalo, AGPL, ~1998). Dominio `dedalo.dev` tomado.
Productos distintos (patrimonio vs framework de agentes IA) pero mismo nombre
mitológico → riesgo SEO/confusión OSS. Alternativas: (A) mantener Dédalo +
disclaimer, (B) rebrand parcial anclado en Cetro, (C) dominio/nombre alternativo
(`getcetro.dev`, `dedalo-fw.dev`, etc.).

**Decisión (A):** Mantener el nombre **Dédalo** y la identidad mitológica
(Ícaro, Cetro, laberinto). Claridad de producto primero: disclaimer en README
(«Not affiliated with dedalo.dev (Cultural Heritage CMS)») y tagline distintivo
(*AI agent work framework* / CLI `cetro`). Sin contacto legal agresivo.
Dominio propio (si se compra) queda como seguimiento opcional, no bloqueante.

**Implicaciones:**
- README (y About/topics de GitHub cuando se editen) deben dejar el dominio claro.
- No reescribir ARCHITECTURE/SPEC_BRAND ni renombrar el CLI por esta colisión.
- Reabrir hacia B/C = entrada REVISADO autorizada solo por Justin.

---

### [LEGAL-01] Licencia Apache-2.0 + boundary Memphigram en NOTICE/README

**Fecha:** 2026-07-19 · **Estado:** CERRADA · **Área:** LEGAL
**Ticket:** TKT-141 (OSS-01)

**Contexto:** Release OSS v0.1 exige LICENSE formal y declaración explícita de
que Dedalo no redistribuye Memphigram. Alternativa MIT descartada a favor del
patent grant de Apache-2.0 (alineado a `[PRODUCT-01]` alternativa A).

**Decisión:** El repo se publica bajo **Apache License 2.0** (`LICENSE` oficial).
`NOTICE` lleva copyright 2026 Justin Serna y el boundary con Memphigram.
README §Licencia + §Relación con Memphigram. Happy path sin cuenta Memphigram.

**Implicaciones:**
- No meter keys, `.env` Memphigram ni código comercial en el árbol OSS.
- Dogfooding vía MCP del usuario = integración externa opcional.
- Reabrir licencia = entrada REVISADO autorizada solo por Justin.

---

### [PRODUCT-01] Orientación OSS v0.1 — framework completo, separado de Memphigram

**Fecha:** 2026-07-19 · **Estado:** CERRADA · **Área:** PRODUCT
**Cierre:** al aplicar TKT-141 / `[LEGAL-01]` (alternativa A + Apache-2.0)

**Contexto:** Meta estratégica: Dedalo publicable opensource (happy path limpio).
Memphigram sigue comercial. Alternativas: (A) framework completo OSS, (B) solo
CLI, (C) reference dump sin polish — ver `docs/SPEC_OSS_V01.md` §6.

**Decisión (A):** Publicar Dedalo como framework completo (proceso 7 etapas +
`cetro` + templates/skills), licencia **Apache-2.0**, Windows-first ([ARCH-01]),
sin código/keys de Memphigram. v0.1 = LICENSE + docs truth + happy path máquina
limpia + sanitize paths. Fuera de v0.1: `providers refresh`, `fw mcp`, npm/.exe.

**Implicaciones:**
- Proyecto Memphigram nature **PRODUCT** (dogfooding Dedalo ≠ backlog SaaS).
- Tickets OSS solo en proyecto Dedalo.
- MDT no requerido: cierre humano implícito al avanzar TKT-141 con A+Apache.

---

### [ARCH-06] No distribuir `cetro` como .exe sin firmar; `fw.mjs` + Node interpretado sigue siendo el modelo primario

**Fecha:** 2026-07-08 · **Estado:** CERRADA · **Área:** ARCH

**Contexto:** Al evaluar distribución para el equipo, se probó compilar `cetro`
con Node SEA (Single Executable Applications, nativo desde Node 20+, cero
dependencia nueva — coherente con `[ARCH-02]`). Se verificó en vivo: `node:sqlite`
sobrevive empaquetado (funciona dentro del binario compilado), pero el proceso
de inyección (`postject`) **rompe la firma Authenticode de `node.exe`** —
`Get-AuthenticodeSignature` confirma `Valid` en el original, `NotSigned` en el
binario de 91 MB resultante.

**Decisión:** Un `.exe` sin firmar tiene el mismo perfil que el binario de
`engram.exe` que Windows Application Control bloqueó ese mismo día (ver
HYBRIS "engram.exe"). Para un compañero de equipo, la única salida sería
compilar el SEA él mismo localmente — lo cual exige tener Node instalado de
todos modos, anulando la ventaja que se buscaba. Se mantiene `fw.mjs`
interpretado por Node como modelo de distribución: `node.exe` ya viene
firmado y de confianza en la mayoría de máquinas Windows; un binario nuevo
sin firmar no.

**Implicaciones:**
- El onboarding de equipo requiere Node ≥22.5 instalado — no se elimina ese
  requisito con un `.exe`.
- Reabrir esta decisión solo se justifica si se adquiere un certificado de
  firma de código (Authenticode) — inversión real, no una tarea gratis.
- La ruta hardcodeada a la máquina de Justin en los shims de `cetro` (bug
  real encontrado en esta misma investigación) se corrige por separado en
  `scripts/install.ps1`, independiente de si algún día se compila o no.

---

### [DATA-04] Proveedores nvidia/Google/Moonshot registrados en models.json con precios verificados

**Fecha:** 2026-07-08 · **Estado:** CERRADA · **Área:** DATA

**Contexto:** El loop tipado-any (`HYBRIS.md`) usó los 3 proveedores en producción
real, pero `models.json` no los tenía registrados — la comparación de costos
dependió de rescatar datos a mano de streams JSON guardados, no del sistema
diseñado para eso.

**Decisión:** Se agregan `nvidia`, `google`, `moonshot` a `providers`, con
precios reales verificados por búsqueda web (no inventados, regla explícita
del archivo): `nvidia-deepseek-v4-flash` $0.14/$0.28 por M tokens,
`google-gemini-2.5-flash` $0.30/$2.50, `moonshotai-kimi-k2.7-code` $0.95/$4.00
(plataforma oficial `platform.kimi.ai`, no el proveedor más barato de terceros
como DeepInfra). `moonshot` marcado `external-cn` — mismo riesgo de privacidad
que `zhipu`/GLM-5.2.

**Implicaciones:**
- Loops futuros con estos proveedores pueden capturar costo real vía
  `cetro task-start`/`task-close` sin rescate manual.
- Notas de cuota observada quedan documentadas por proveedor (nvidia ~48
  req/ventana, Google ~20 req/día en proyectos nuevos — ambas no oficiales,
  solo lo observado en logs reales del 2026-07-08).
- `moonshot` NUNCA usarse con datos de cliente o clase crítica.

---

### [ARCH-05] Comando global `cetro`, instalado en el PATH de usuario

**Fecha:** 2026-07-07 · **Estado:** CERRADA · **Área:** ARCH

**Contexto:** Justin señaló que instalar y usar Dédalo se sentía complejo:
`node ..\..\Dedalo\fw\fw.mjs <comando>` en cada invocación, con rutas
relativas frágiles (rotas de fábrica en cualquier proyecto anidado a más de
2 niveles de `Desktop/`, ej. `Sistemas/Automaticos/HDV`). El nombre obvio,
`fw`, resultó colisionar con el alias nativo de PowerShell `Format-Wide` —
`fw status` no hacía nada, sin error visible.

**Decisión:** El comando invocable globalmente es **`cetro`** (ya asignado
a "el CLI" en la convención de naming de `ARCHITECTURE.md`). Se instala
como dos shims en `C:\Users\justi\bin` (ya en el PATH de Git Bash por
convención MSYS, agregado ahora también al PATH de usuario de Windows para
PowerShell/cmd): `cetro.cmd` (Windows) y `cetro` (bash, shebang) — ambos
delegan a `node C:\...\Dedalo\fw\fw.mjs %*`. El script interno sigue
llamándose `fw.mjs`/viviendo en `fw/` — solo cambió el nombre del comando
que un humano o agente escribe.

**Implicaciones:**
- `templates/CLAUDE.base.md` y los CLAUDE.md ya fusionados (Engram,
  NexoContable) usan `cetro <comando>`, nunca la ruta relativa.
- `init-project.ps1`/`sync-agents.ps1` no necesitan cambios (no invocan
  `fw` por nombre, usan rutas absolutas al script).
- Nuevo proyecto onboardeado en cualquier profundidad de carpeta funciona
  igual — el bug de ruta relativa queda eliminado de raíz, no parcheado.
- Si `cetro` alguna vez colisiona con algo (verificado libre en 2026-07-07):
  reabrir esta decisión, no renombrar en silencio.

---

### [ARCH-04] El root canónico del framework es el repo entero, con .mcp.json propio

**Fecha:** 2026-07-07 · **Estado:** CERRADA · **Área:** ARCH

**Contexto:** La DB del framework nació con `--root fw` mientras el DECISIONS_LOG/HYBRIS viven en `<repo>/docs/` — el mapa de graph-render salía parcial y cada comando necesitaba `--root fw` como excepción (desviación detectada en tarea 5b).

**Decisión (Justin):** El proyecto Dédalo es el repo entero. `--root` por defecto (cwd en la raíz del repo) resuelve la DB, docs y export. El repo lleva `.mcp.json` propio con `codebase-memory-mcp` para que el mapa incluya nodos de código.

**Implicaciones:**
- `<repo>/.framework/config.json` apunta `data_dir` a la DB existente (se reutiliza, no se re-migra); `fw/.framework/` se elimina.
- El export vive en `<repo>/docs/export/` (se mueve el snapshot).
- `.framework/` a nivel repo va a `.gitignore` (config local por máquina).
- Todos los comandos y prompts futuros usan la raíz del repo como cwd, sin `--root fw`.

---

### [PROCESS-03] Cambios de parámetros solo con evidencia (SPRT simplificado)

**Fecha:** 2026-07-07 · **Estado:** CERRADA · **Área:** PROCESS

**Contexto:** Los umbrales de regulación y scoring son fáciles de "ajustar por intuición", lo que degrada la credibilidad del sistema.

**Decisión:** Ningún valor de `fw/defaults.json` ni umbral de las specs se cambia sin ≥10 casos de telemetría que lo soporten, registrados como entrada en este log.

**Implicaciones:**
- `fw tier-report` y `HYBRIS.md` son los mecanismos para acumular esa evidencia.
- Un agente que crea que un umbral está mal lo anota en HYBRIS como hipótesis, no lo cambia.

---

### [DATA-03] Umbrales y parámetros personalizables: defaults.json + overrides por proyecto

**Fecha:** 2026-07-07 · **Estado:** CERRADA · **Área:** DATA

**Contexto:** Los umbrales (floor de constraints 0.45, corte de búsqueda 0.15, presupuesto GPU 0.75, dedup 0.88, boost de uso +0.05…) estaban hardcodeados en `fw.mjs`, lo que impedía personalizar sin tocar código y contradecía la meta de framework personalizable.

**Decisión:** Todos los parámetros numéricos y de comportamiento viven en `fw/defaults.json` (versionado, documentado inline). Cada proyecto puede sobreescribir cualquier clave en `.framework/config.json` bajo `"overrides": {}`. Resolución: override del proyecto → default del framework. Nunca valores mágicos en el código.

**Implicaciones:**
- `fw.mjs` carga defaults+overrides al inicio (función `loadParams()`).
- Cambiar un default del framework = entrada aquí ([PROCESS-03] aplica).
- Cambiar un override de proyecto es libre — es la vía de personalización.

---

### [DATA-02] fw.db es el único almacén de telemetría; JSONL solo como export

**Fecha:** 2026-07-07 · **Estado:** CERRADA · **Área:** DATA

**Contexto:** Las primeras specs mencionaban `.framework/telemetry.jsonl` como registro y a la vez `fw task-close` escribía en `fw.db` — dos fuentes contradictorias que un ejecutor delegado no podría resolver.

**Decisión:** El almacén único es `fw.db` (tabla `tasks`). El JSONL existe solo como formato de export versionado en git (`fw export`) y de reconstrucción (`fw rebuild`). Nunca se escribe a mano.

**Implicaciones:**
- `init-project.ps1` ya no crea `telemetry.jsonl`.
- Toda spec que mencione telemetría referencia `fw task-close` / `fw.db`.

---

### [ARCH-03] fw.mjs modular: dispatcher + lib/ por dominio

**Fecha:** 2026-07-07 · **Estado:** CERRADA · **Área:** ARCH

**Contexto:** `fw.mjs` es un solo archivo (~300 líneas). Con los 9 comandos pendientes (doctor, onboard, migrate, icaro, graph-render, mcp-client, export/rebuild, sleep, tier-report) superaría las 1500 líneas — inmantenible y propenso a conflictos entre agentes trabajando en paralelo.

**Decisión:** `fw.mjs` queda como dispatcher delgado (parseo de args + switch que importa). La lógica vive en `fw/lib/<dominio>.mjs`: `db.mjs` (apertura, schema, resolución de ruta), `embed.mjs`, `lessons.mjs`, `telemetry.mjs`, `gpu.mjs`, `doctor.mjs`, `onboard.mjs`, `icaro.mjs`, `mcp-client.mjs`, `graph.mjs`. Cada módulo exporta funciones puras testeables.

**Implicaciones:**
- La primera tarea de implementación delegada incluye esta refactorización.
- Un comando nuevo = un módulo nuevo + un case en el dispatcher; no se toca lo demás.

---

### [ARCH-02] Cero dependencias en fw/ — solo Node stdlib

**Fecha:** 2026-07-07 · **Estado:** CERRADA · **Área:** ARCH

**Contexto:** La portabilidad entre editores y máquinas es una promesa central; cada dependencia npm es una superficie de fallo y de instalación.

**Decisión:** `fw/` usa exclusivamente Node stdlib: `node:sqlite`, `fetch`, `node:child_process`, `node:crypto`, `node:fs`, `node:path`, `node:test`. Requiere Node ≥ 22.5 (idealmente 24). Sin package.json con dependencies.

**Implicaciones:**
- Tests con `node:test` + `node --test` (nada de vitest/jest aquí).
- El cliente MCP se implementa a mano (JSON-RPC stdio, ~60-80 líneas) en vez de usar un SDK.
- Si algo parece imposible sin dependencia: anotar en HYBRIS y consultar, no instalar.

---

### [ARCH-01] Windows-first en v1

**Fecha:** 2026-07-07 · **Estado:** CERRADA · **Área:** ARCH

**Contexto:** Los scripts de instalación son `.ps1`, las rutas usan `%LOCALAPPDATA%`, la detección de GPU usa `nvidia-smi`/WMI. Soportar macOS/Linux ahora duplicaría el trabajo sin usuario real que lo necesite.

**Decisión:** v1 es Windows-first, explícitamente. `fw.mjs` evita rutas hardcodeadas de Windows donde sea gratis hacerlo (usa `node:path`, `os.homedir()`), pero no se prueba ni se promete nada fuera de Windows 11 + PowerShell 5.1.

**Implicaciones:**
- Los `.ps1` se mantienen en ASCII puro (PowerShell 5.1 corrompe UTF-8 sin BOM al parsear — bug real del 2026-07-07, ver INCIDENT_LOG del repo si se crea).
- Portar a otro OS = decisión REVISADO nueva, no un PR silencioso.

---

### [INFRA-01] Ollama local como única dependencia de inferencia de fw

**Fecha:** 2026-07-07 · **Estado:** CERRADA · **Área:** INFRA

**Contexto:** Embeddings (EmbeddingGemma) e Ícaro (gemma4) necesitan un runtime local.

**Decisión:** Ollama en `localhost:11434` (configurable con `FW_OLLAMA_URL`) es el único runtime de inferencia que `fw` conoce. Toda llamada de chat/advisor pasa `think:false` explícito (la familia Gemma4/Qwen emite thinking tokens ocultos: 408 vs 6 tokens medidos — mismo bug que Anima `callLocal()`).

**Implicaciones:**
- Sin Ollama todo degrada elegante: lecciones sin embedding (FTS5), Ícaro no disponible con mensaje claro.
- `fw doctor` verifica y auto-descarga los modelos que falten.

---

<!-- Las entradas nuevas se agregan ARRIBA de esta línea. -->
