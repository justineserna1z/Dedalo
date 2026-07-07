# CHANGELOG — Dédalo

## 0.1.0 — 2026-07-07

Primera versión pública (github.com/andrewcorpdesing-coder/Dedalo).

- Diseño completo de 3 capas (proceso, memoria, regulación) destilado de la
  auditoría del workspace 2026-07-06.
- `fw` CLI funcional: lecciones con embeddings (EmbeddingGemma/Ollama, MRL 256d),
  telemetría, gpu-detect, config, task-start/close, review-add, status.
- Scripts de instalación y sincronización de entrypoints (CLAUDE.md → AGENTS.md,
  .cursor/rules, GEMINI.md), probados end-to-end.
- 9 specs de diseño para lo pendiente (doctor, onboard, migrate, icaro,
  graph-render, mcp-client, export/rebuild, sleep, tier-report).
- Gobernanza propia: DECISIONS_LOG (7 decisiones CERRADAS), HYBRIS (4 hipótesis
  falsables definidas), HANDOFF para continuación entre agentes.
