# Tareas 5a + 5b — Cliente MCP stdio + graph-render

> Archivado 2026-07-07. Ejecutor: Cursor.

Dos tareas EN SECUENCIA, commit y gate separados.

## TAREA 5a — Cliente MCP stdio embebido (`fw/lib/mcp-client.mjs`)

Cliente JSON-RPC 2.0 mínimo para habidores MCP por stdio, sin dependencias.

- API: `mcpCall(root, serverName, toolName, args, opts)` y `mcpListTools(root, serverName)`
- Solo entradas con `"command"` en `<root>/.mcp.json`; `"type":"http"` → error claro exit 2
- Transporte: spawn → initialize → notifications/initialized → tools/call → SIGTERM/kill
- Timeouts en `defaults.json` → `"mcp": { connect_timeout_ms, call_timeout_ms, kill_timeout_ms }`
- Tests: `fw/test/fixtures/fake-mcp-server.mjs` + `fw/test/mcp-client.test.mjs`

**Commit 1:** `fw mcp-client: cliente JSON-RPC stdio embebido (initialize/tools-call, timeouts, fixture de pruebas)`

## TAREA 5b — `fw graph-render` (`fw/lib/graph.mjs`)

Genera `<root>/docs/.framework/mapa-YYYY-MM-DD.html` — HTML autocontenido offline.

Fuentes: MCP código (degradación), fw.db lessons/tasks, DECISIONS_LOG, INCIDENT_LOG.

Aristas v1-lite: Task→Archivo, Incident→Lesson, Lesson→Archivo.

HTML según SPEC_ONBOARDING §4 + paleta SPEC_BRAND §3. Cold-start §5.

Integraciones: `--open`, paso 6 de onboard, `--json` con contadores.

**Commit 2:** `fw graph-render: mapa código+conocimiento autocontenido (SVG force layout, paleta con semántica, cold-start honesto) + enchufe en onboard`

## Verificación 5b — desviación documentada

`node fw/fw.mjs graph-render --root fw` genera mapa **degradado** (sin `.mcp.json` en `fw/`) con las **8 lecciones** de fw.db, incluido canario `source: "Fable 5, despedida 2026-07-07"` (lección id 7). **0 decisiones** porque `DECISIONS_LOG.md` del repo Dédalo vive en `<repo>/docs/`, no en `fw/docs/` — comportamiento correcto dado `--root fw`; el parseo de decisiones/incidentes se verifica en tmpdir (`graph.test.mjs`).

## Resultado ejecutor

| Gate | Estado |
|---|---|
| 5a tests | 54/54 (49 previos + 5 nuevos) |
| 5a live fixture | OK |
| 5a bonus codebase-memory-mcp | OK — 14 tools |
| 5b tests | 61/61 (+7 graph) |
| 5b live `graph-render --root fw` | exit 2 degradado, 8 lecciones, nota MCP visible |
| onboard scratch | mapa ok; exit 2 si preflight 5/6 (no fatal) |
| `status --root fw` | 8 lecciones intactas |
