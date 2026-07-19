# Matriz de contraste — código ↔ specs ↔ README

> Generada 2026-07-19. Fuente de verdad del **código** = `fw/`, `scripts/`, tests
> (`node --test fw/test/*.test.mjs` → **100/100 pass**). Si README o una spec
> contradicen el código, gana el código y se actualiza el doc.
>
> Leyenda: **COVERED** implementado y con tests/verificación · **PARTIAL**
> existe pero incompleto o no verificado en happy-path ajeno · **MISSING**
> no existe en código · **SPEC-ONLY** documentado/prometido, sin comando ·
> **STALE-DOC** el doc dice otra cosa que el código.

---

## CLI `cetro` / `fw.mjs`

| Capacidad | Código | Spec | README (antes 2026-07-19) | Veredicto |
|---|---|---|---|---|
| `init`, `gpu-detect`, `config` | `fw.mjs` + libs | SPEC_CLI / MODEL_ROUTING | Construido | **COVERED** |
| `lesson-add` / `lessons-search` / `embed-pending` | `lessons.mjs`, `embed.mjs` | SPEC_DATA_LAYER | Construido | **COVERED** |
| `task-start` / `task-close` / `review-add` / `status` | `telemetry.mjs` | SPEC_CLI, REGULACIÓN | Construido | **COVERED** |
| `migrate` | `migrate.mjs` + tests | SPEC_DATA_LAYER | No listado | **COVERED** (doc stale) |
| `doctor` | `doctor.mjs` + tests; smoke 6/6 ok | implícito en ONBOARDING | *Pendiente* | **COVERED** / **STALE-DOC** |
| `export` / `rebuild` | `export.mjs` + tests; `docs/export/*.jsonl` | SPEC_DATA_LAYER §5 | *Pendiente* | **COVERED** / **STALE-DOC** |
| `onboard` / `--verify` | `onboard.mjs` + tests | SPEC_ONBOARDING | *Pendiente* | **COVERED** / **STALE-DOC** |
| `graph-render` + MCP client | `graph.mjs`, `mcp-client.mjs` + tests | SPEC_MEMORY_GRAPH | *Pendiente* | **COVERED** / **STALE-DOC** |
| `icaro` | `icaro.mjs` + tests | SPEC_MASCOT / BRAND | *Pendiente* | **COVERED** / **STALE-DOC** |
| `prod-unlock` / `status` / `lock` | `prod.mjs` + tests | SPEC_SECURITY | *Pendiente* | **COVERED** / **STALE-DOC** |
| `sleep` | `sleep.mjs` + tests | REGULACIÓN / DATA | No listado | **COVERED** |
| `tier-report` | `tier-report.mjs` + tests | REGULACIÓN | *Pendiente* | **COVERED** / **STALE-DOC** |
| `providers refresh` | `providers.mjs` + tests (TKT-144) | SPEC_PROVIDERS_REFRESH | — | **COVERED** |
| `fw mcp` (server stdio) | `mcp-server.mjs` + tests (TKT-144) | SPEC_MCP_SERVER | — | **COVERED** |

## Scripts y distribución

| Capacidad | Código | Docs | Veredicto |
|---|---|---|---|
| `scripts/install.ps1` (shims `cetro`, PATH) | Existe, idempotente | HANDOFF §Qué sigue #1 dice "no existe" | **COVERED** / **STALE-DOC** (HANDOFF) |
| `scripts/init-project.ps1` | Existe | README | **COVERED** |
| `scripts/sync-agents.ps1` | Existe | SPEC_PORTABILITY, README | **COVERED** |
| `scripts/register-sleep-task.ps1` | Existe | HANDOFF | **COVERED** |
| `LICENSE` / `NOTICE` | Apache-2.0 + NOTICE (TKT-141) | OSS-01 / LEGAL-01 | **COVERED** |
| `package.json` (npm global) | Ausente (probado y descartado temporalmente) | HANDOFF | **MISSING** (opcional v0.1) |
| Firmado `.exe` / SEA | Descartado [ARCH-06] | DECISIONS_LOG | **COVERED** (decisión: no hacer) |

## Templates, skills, gobernanza

| Pieza | Estado | Veredicto |
|---|---|---|
| `templates/*` | Presentes | **COVERED** |
| `skills/flow`, `module-audit`, `spec-dev` | Presentes | **COVERED** |
| `docs/DECISIONS_LOG.md` | 8+ decisiones CERRADAS | **COVERED** |
| `docs/specs/` (specs de tarea) | Directorio ausente hasta 2026-07-19 | **PARTIAL** (convención ARCH sin carpetas) |
| `HYBRIS.md` | Hipótesis H1–H5 | **COVERED** |
| Boundary Memphigram / keys | No documentado como política OSS | **MISSING** |

## Happy path OSS (máquina limpia)

| Paso | Estado real | Veredicto |
|---|---|---|
| Clone → `install.ps1` → `cetro` en PATH | Smoke 8/8 autor 2026-07-19; VM ajena opcional | **COVERED** (doc + smoke); VM = residual humano |
| `cetro doctor` | Implementado; depende de Ollama opcional | **COVERED** (degrada) |
| `lesson-add` → `lessons-search` | Implementado | **COVERED** |
| `task-close` | Implementado | **COVERED** |
| `sync-agents.ps1` en proyecto consumidor | Implementado | **COVERED** |
| Docs README alineados con reality | Sync 2026-07-19 (OSS-03) | **COVERED** |
| Sin paths personales en templates | Placeholders + `%USERPROFILE%\bin` (TKT-143) | **COVERED** |
| Sin secretos / keys en repo | Sin keys reales halladas; `auth: api-key` es metadata | **COVERED** (vigilancia) |

## Resumen ejecutivo

| Categoría | Conteo aproximado |
|---|---|
| COVERED (CLI v1 backlog) | ~18 comandos/áreas |
| STALE-DOC (README/HANDOFF/CHANGELOG/ADOPTION) | Corregido en OSS-03 (2026-07-19) |
| SPEC-ONLY / MISSING para v0.1 OSS | (cerrado en sprint: LICENSE, happy path, sanitize, providers, mcp) |
| Fuera de alcance actual | npm publish, macOS/Linux, Authenticode |

**Conclusión:** el producto CLI descrito en HANDOFF (backlog 10/10) **está construido**.
Lo que falta para “completo y publicable opensource” no es re-implementar doctor/onboard/etc.,
sino **empaquetado legal + docs verdaderos + happy path en máquina limpia + boundary Memphigram**.
