# Tarea 6 — `fw icaro` advisor local

> Archivado 2026-07-07. Ejecutor: Cursor.

## Objetivo

`fw/lib/icaro.mjs` + case en el dispatcher.

**Uso:** `fw icaro "¿por qué esta tabla usa soft-delete en vez de borrar?"`

## Secuencia interna (SPEC_MASCOT §4)

1. Resolver modelo local: `config.json` → `local_model` (gpu-detect si falta). Override `params.icaro.model` gana.
2. Contexto: `lessons-search` interno con `noBoost: true` (HYBRIS H5 — no contaminar métrica de uso).
3. Prompt Ollama `/api/chat` con system caveman + lecciones + `think: false` SIEMPRE ([INFRA-01]).
4. Salida: `[borrador]` siempre; `[revisar en T2]` si heurística (extracción multi-campo o dominio crítico).
5. Telemetría: `icaro-query`, tipo `advisor`, ejecutor `icaro`, modelo `icaro-<variant>`, costo 0.

## Degradación

- Sin Ollama → exit 2, mensaje claro (`ollama serve`).
- Sin modelo → pull como doctor o mensaje con `ollama pull`.

## Flags

- `--json` → `{answer, prefix, lessons_used, model, eval_count, dur_ms}`
- `--no-lessons` → salta búsqueda de contexto

## Parámetros nuevos (`defaults.json` → `icaro`)

`timeout_ms`, `lessons_top_k`, `prefix_revisar_t2` (además de think, prefix_borrador, max_output_tokens).

## Tests (`fw/test/icaro.test.mjs`)

- `think:false` siempre en payload
- Prefijos `[borrador]` / `[revisar en T2]` según heurística
- Lecciones en system cuando hay resultados
- Degradación sin Ollama
- `noBoost` verificable (weight intacto)

## Verificación obligatoria (desde raíz del repo, sin `--root fw`)

1. `node --check` + `node --test fw/test/*.test.mjs` → verde
2. En vivo con Ollama: pregunta SSE → cita lección Coolify, `[borrador]`, <15s
3. `--json` clasificación 1 palabra → `eval_count` <40
4. Pregunta extracción JSON → `[revisar en T2]`
5. `fw status` → telemetría `icaro`, 8 lecciones intactas

## Commit

`fw icaro: advisor local (gemma4 vía Ollama, think:false, lecciones inyectadas sin boost, heurística revisar-en-T2, telemetría costo 0)`
