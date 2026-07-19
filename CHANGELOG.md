# CHANGELOG — Dédalo

## Unreleased — docs / OSS prep (2026-07-19)

- Matriz código↔docs: `docs/CONTRAST_MATRIX.md` (CLI v1 COVERED; gaps = OSS).
- Orientación OSS: `docs/SPEC_OSS_V01.md` + specs `docs/specs/OSS-01`…`OSS-05`.
- **OSS-03 / TKT-145:** README/HANDOFF/CHANGELOG/ADOPTION alineados al código
  real (CLI v1 completo; `FW_DATA_DIR`/`migrate`/`prod-unlock`/`install.ps1`
  ya no figuran como “pendientes de implementar”).
- **OSS-01 / TKT-141:** `LICENSE` Apache-2.0 + `NOTICE` + boundary Memphigram
  en README; `[LEGAL-01]` y `[PRODUCT-01]` CERRADAS (alternativa A).
- **OSS-04 / TKT-143:** templates/docs sin `C:\Users\justi\...`;
  `mcp.base.json` con placeholders; `.mcp.json` gitignored + `.mcp.example.json`.
- **OSS-02 / TKT-142:** `docs/HAPPY_PATH.md` + smoke 8/8 (install/doctor/lessons/
  task/init-project/sync-agents) en máquina del autor.
- **OSS-05 / TKT-144:** `cetro providers refresh [--apply]` (tamaños Ollama, sin
  tocar precios) + `cetro mcp` (stdio: fw_lessons_search/lesson_add/task_close/status).
  Specs: `SPEC_PROVIDERS_REFRESH.md`, `SPEC_MCP_SERVER.md`. Tests 110/110.
- **ADOPT-01 / TKT-146 + ADOPT-05 / TKT-150:** README landing OSS (problema → 60s
  → install); status interno movido a `docs/STATUS.md`.
- **ADOPT-02 / TKT-147:** `docs/GETTING_STARTED.md` tutorial 5–10 min (ES).

## 0.1.0 — 2026-07-07

Primera versión pública (github.com/andrewcorpdesing-coder/Dedalo).

- Diseño completo de 3 capas (proceso, memoria, regulación) destilado de la
  auditoría del workspace 2026-07-06.
- `fw` / `cetro` CLI: lecciones con embeddings (EmbeddingGemma/Ollama, MRL 256d),
  telemetría, gpu-detect, config, task-start/close, review-add, status.
- Post-0.1.0 (mismo ciclo, ver HANDOFF): migrate, doctor, export/rebuild,
  onboard, graph-render + mcp-client, icaro, prod-unlock, sleep, tier-report,
  `scripts/install.ps1` — backlog CLI 10/10.
- Scripts de instalación y sincronización de entrypoints (CLAUDE.md → AGENTS.md,
  .cursor/rules, GEMINI.md), probados end-to-end.
- Specs de diseño en `docs/SPEC_*.md`; gobernanza: DECISIONS_LOG, HYBRIS, HANDOFF.
