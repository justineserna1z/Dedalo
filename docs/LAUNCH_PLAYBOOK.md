# Dédalo — Playbook de lanzamiento OSS

**Fecha:** 2026-07-21 · **Objetivo:** reconocimiento en la comunidad dev de agentes de código, con honestidad como estrategia. Dédalo se lanza por su valor propio; la integración con Memphigram se descubre sola desde el README.

**Contexto competitivo (research 2026-07-21):** nadie combina specs obligatorios + incidentes→reglas + telemetría + memoria cross-editor. Comparables por pieza: GitHub Spec Kit (proceso), claude-mem (memoria, ~72K★), OpenSpec (~52K★), BMAD-Method (~48K★), Mem0 (Series A US$24M — la categoría "agent memory" es financiable). El estándar AGENTS.md (Linux Foundation, 60K+ repos) resuelve solo contexto estático.

---

## Fase 0 — Repo readiness (agosto, ratos muertos; NO bloquea pilotos de Memphigram)

Nada se promociona hasta completar esto. Un lanzamiento con repo a medias quema la única primera impresión.

- [ ] **README bilingüe**: `README.md` (ES, actual) + `README.en.md` con link cruzado arriba. HN/Reddit son en inglés; sin versión EN no hay Show HN.
- [ ] **Demo visual de 60–90s** en el README: GIF o asciinema del flujo real — `cetro lesson-add` → `lessons-search` → `task-close` con telemetría. Los repos con demo visual convierten visitantes a stars varias veces mejor.
- [ ] **CONTRIBUTING.md** — cómo correr, cómo probar, estilo de PRs.
- [ ] **3–5 good-first-issues** etiquetadas — señal de "este proyecto quiere comunidad".
- [ ] **Framing honesto de limitaciones, arriba y sin vergüenza**: "v1 es Windows-first (PowerShell)". Ángulo, no disculpa: los dev tools son siempre mac-first; hay una audiencia Windows enorme y desatendida. HN premia la honestidad y castiga el overclaiming.
- [ ] **La sección Memphigram queda como está** (ya es honesta: "Dédalo no depende de Memphigram", tabla comparativa clara). No agrandarla — es el embudo, funciona por discreción.
- [ ] Verificar: `install.ps1` corre limpio en máquina virgen (el HAPPY_PATH.md ya existe — ejecutarlo literal una vez más).
- [ ] **Poda de lecciones (gap de producto detectado por el research):** antes de que crezcan los INCIDENT_LOG reales, implementar caducidad/archivado de lecciones — el "envenenamiento de memoria" (stale beliefs inyectadas al contexto) es la crítica técnica #1 que va a recibir de gente que sabe. Tenerla resuelta —o al menos en el roadmap visible— antes del Show HN.

## Fase 1 — Soft launch en nichos (septiembre)

Orden: primero donde el público es pequeño y afín (feedback barato, errores baratos), después lo grande.

1. **PR a listas awesome**: `awesome-claude-code` y similares (claude-mem creció ahí). Esfuerzo: 30 min. Ganancia: descubrimiento pasivo permanente.
2. **Comunidades hispanas primero** — ahí el español es ventaja competitiva, no limitación, y casi no hay competencia de herramientas de agentes en ES: r/programacion, r/devsarg, Frontend Café (Discord), comunidades de Platzi/Código Facilito si hay acceso. Post: historia real de dogfooding, no anuncio.
3. **Nichos de agentes de código (EN)**: r/ClaudeCode, r/ClaudeAI, r/cursor, Discord oficial de Anthropic (canal community projects). Formato: "I built X because my agents kept doing Y" + GIF + link. Un subreddit por semana, no spam simultáneo.
4. **X/Twitter**: thread build-in-public del origen (los incidentes reales que motivaron INCIDENT_LOG → reglas DO NOT REVERT). Etiquetar conceptos, no personas.

**Regla:** responder TODO comentario/issue en <24h durante esta fase. La velocidad de respuesta del maintainer es lo que convierte curiosos en usuarios.

## Fase 2 — Lanzamiento principal (octubre, con el repo curtido por la Fase 1)

1. **Show HN** — martes a jueves, 8–10 AM ET. Título formato: `Show HN: Dédalo – Spec-driven process and persistent memory for AI coding agents`. Primer comentario propio: la historia honesta (por qué existe, qué no hace, por qué Windows-first, link al doc de arquitectura). No defenderse en los comentarios — agradecer y anotar.
2. **Artículo narrativo en dev.to** (mismo día o víspera): "Why my AI agents kept repeating the same mistakes — and the framework I built to stop it". Historia → dolor → solución → lecciones. El link a Dédalo al final, no al principio.
3. **Product Hunt**: opcional, solo si la Fase 1 dejó ≥100 stars (sin base de apoyo, PH es ruido).

## Fase 3 — Sostenido (noviembre+)

- Cada lección/incidente real del dogfooding → post corto (la materia prima se genera sola).
- Release notes regulares aunque sean pequeñas — un repo que respira retiene watchers.
- Medir mensualmente el embudo: stars/clones → tráfico al README §Memphigram → demos. Si el embudo no mueve nada en 90 días, Dédalo sigue valiendo como credibilidad/marca personal — pero se le baja la prioridad como canal.

## Reglas no negociables

1. **Nunca vender Memphigram en un post de Dédalo.** El bait-and-switch mata la confianza dev de forma permanente.
2. **Story-driven siempre**: cada post nace de un incidente/lección real, nunca de una feature list.
3. **Honestidad sobre limitaciones antes de que las descubran** (Windows-first, sin macOS/Linux tier-1, memoria local no sincronizada).
4. **Cadencia sobre intensidad**: mejor 1 post/semana durante 3 meses que 10 posts en la semana de lanzamiento.
5. **Agosto es de los pilotos de Memphigram** — este playbook vive de tiempo residual hasta septiembre.
