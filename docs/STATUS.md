# STATUS — estado interno del repo Dédalo

> No es la landing pública (eso es `README.md`). Actualizado 2026-07-19.
> Para agentes que trabajan *en* este repo: ver también `HANDOFF.md`.

## CLI / producto

Backlog CLI v1 **completo**. Tests: `node --test fw/test/*.test.mjs` → **110/110**.

Comando global: **`cetro`** (`scripts/install.ps1`). No uses `fw` en PowerShell
(colisiona con alias `Format-Wide`).

**Comandos:** `init`, `gpu-detect`, `config`, lecciones + embeddings, telemetría
(`task-start`/`task-close`/`review-add`/`status`), `migrate`, `doctor`,
`export`/`rebuild`, `onboard`, `graph-render` + `mcp-client`, `icaro`,
`prod-unlock`/`status`/`lock`, `sleep`, `tier-report`,
`providers refresh [--apply]`, `mcp` (stdio).

**Scripts:** `install.ps1`, `init-project.ps1`, `sync-agents.ps1`,
`register-sleep-task.ps1`.

## Mapa del repo (para navegación)

| Ruta | Qué es |
|---|---|
| `ARCHITECTURE.md` | 3 capas (proceso, memoria, regulación) |
| `ADOPTION.md` | Plan de adopción en proyectos del workspace |
| `templates/` | SPEC_TEMPLATE, DECISIONS_LOG, INCIDENT_LOG, CLAUDE.base, mcp.base |
| `skills/` | flow, module-audit, spec-dev |
| `regulation/SPEC_REGULATION.md` | Tiering, F, backpressure |
| `docs/SPEC_*.md` | Specs de diseño |
| `docs/CONTRAST_MATRIX.md` | Código ↔ specs ↔ docs |
| `docs/SPEC_OSS_V01.md` | Orientación OSS v0.1 |
| `docs/HAPPY_PATH.md` | Checklist 8/8 máquina limpia |
| `docs/VM_TEST_PLAN.md` | Plan VM (VirtualBox en Win Home) |
| `docs/BRIEF_ANIMA_OSS.md` | Brief agentes + IDs Memphigram |
| `fw/fw.mjs` | Dispatcher CLI |
| `HANDOFF.md` | Continuación entre sesiones |

## OSS / adopción (sprint Dedalo OSS v0.1)

| Ítem | Estado |
|---|---|
| LICENSE Apache-2.0 + boundary Memphigram | Hecho (TKT-141) |
| Happy path doc + smoke autor | Hecho (TKT-142); VM ajena = TKT-148 |
| Docs truth CLI | Hecho (TKT-145) |
| Sanitize paths | Hecho (TKT-143) |
| providers refresh + mcp server | Hecho (TKT-144) |
| README landing OSS | Hecho (TKT-146) |
| GETTING_STARTED ES | Hecho (TKT-147) |
| VM 8/8 | TKT-148 |
| Docs EN | TKT-149 |
| STATUS fuera del README | Hecho (TKT-150 — este archivo) |

Matriz detalle: [`CONTRAST_MATRIX.md`](CONTRAST_MATRIX.md).

## Decisiones clave

Ver `docs/DECISIONS_LOG.md`: `[ARCH-01]` Windows-first, `[ARCH-02]` cero deps,
`[ARCH-05]` cetro, `[ARCH-06]` no .exe sin firmar, `[PRODUCT-01]`/`[LEGAL-01]` OSS.
