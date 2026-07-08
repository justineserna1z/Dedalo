# SPEC — Portabilidad universal (cambiar de editor sin perder el framework)

> Objetivo: que Justin pueda moverse entre Claude Code, opencode, Cursor, Antigravity,
> Codex CLI, Gemini CLI o lo que salga mañana, y el framework siga operando entero.

## Principio: tres capas de portabilidad, de más a menos universal

### Capa A — Archivos markdown en git (funciona en TODO)

Todo el conocimiento vive en archivos que cualquier agente puede leer:
`docs/specs/`, `DECISIONS_LOG.md`, `INCIDENT_LOG.md`, `codex-prompts/`, reglas
DO-NOT-REVERT. Ningún editor puede romper esto — es texto plano versionado.

**Entrypoints por agente, UNA sola fuente.** `sync-agents.ps1` genera desde `CLAUDE.md`:

| Archivo generado | Lo lee |
|---|---|
| `AGENTS.md` | Codex CLI, opencode, Cursor, Zed, Antigravity (estándar de facto) |
| `.cursor/rules/framework.mdc` | Cursor (reglas con scope) |
| `GEMINI.md` | Gemini CLI / Antigravity |

Regla: **se edita solo CLAUDE.md** — los demás llevan banner "GENERADO, no editar".
(Esto elimina el anti-patrón de deriva detectado en la auditoría 2026-07-06.)

### Capa B — CLI (`cetro`) — funciona en todo agente que ejecute comandos

`fw/fw.mjs` (Node ≥22, cero dependencias) es el script interno; se invoca desde
cualquier editor/terminal con el comando global **`cetro`** (`C:\Users\justi\bin`,
agregado al PATH de usuario — [ARCH-05], `HANDOFF.md`): `cetro lessons-search
"..."`, `cetro task-close`, `cetro status`. No `fw` — colisiona con el alias
nativo de PowerShell `Format-Wide`. Un agente en Cursor o Antigravity registra
telemetría y recupera lecciones con exactamente los mismos comandos que Claude
Code, desde CUALQUIER carpeta (sin rutas relativas al repo de Dédalo — eso era
un bug real que rompía en proyectos anidados a más de 2 niveles de `Desktop/`,
corregido). La instrucción de usarlos vive en CLAUDE.md → se propaga a todos
los entrypoints por la Capa A.

### Capa C — MCP (v1.1) — integración nativa

Los editores principales ya hablan MCP (Claude Code, Cursor, opencode, Antigravity,
Gemini CLI). `fw mcp` expondrá como MCP server stdio: `fw_lessons_search`,
`fw_task_close`, `fw_lesson_add`, `fw_status`. **Engram ya validó este patrón**
(`engram.exe mcp` + `engram setup` que se auto-integra en claude-code, gemini-cli,
codex y opencode) — fw sigue el mismo camino, o mejor: se evalúa fusionar fw dentro
de engram cuando se recupere su código fuente.

## Dependencias y sus grados de encierro

| Pieza | ¿Atada a un editor? | Mitigación |
|---|---|---|
| Templates/docs | No — markdown | — |
| fw.db + embeddings | No — SQLite + Ollama locales | reconstruible con `cetro rebuild` desde markdown |
| Skills `.claude/skills/` | Formato de Claude Code | el contenido es markdown; sync-agents lo replica como reglas de Cursor/AGENTS.md |
| Plugins (claude-mem, superpowers) | Sí — Claude Code | tratarlos como *mejoras*, nunca como dependencias del proceso |
| HiveMind | No — broker MCP agnóstico | ya diseñado para múltiples instancias |

**Regla de diseño:** ninguna etapa del flujo de 7 puede DEPENDER de una función
exclusiva de un editor. Los plugins aceleran; el framework debe sobrevivir sin ellos.
