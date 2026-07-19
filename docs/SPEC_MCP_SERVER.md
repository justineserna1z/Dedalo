# SPEC — `cetro mcp` (servidor MCP stdio)

> Implementado 2026-07-19 (TKT-144 / OSS-05). Cumple SPEC_PORTABILITY Capa C.

## Comando

```
cetro mcp              # loop JSON-RPC stdin/stdout
cetro mcp --help       # uso humano
cetro mcp --json       # lista tools y sale (CI/agentes)
```

## Tools

| Tool | Acción |
|---|---|
| `fw_lessons_search` | `lessonsSearch` |
| `fw_lesson_add` | `lessonAdd` |
| `fw_task_close` | `taskClose` |
| `fw_status` | `status` |

## Ejemplo `.mcp.json` (local, no commitear paths)

```json
{
  "mcpServers": {
    "dedalo": {
      "command": "node",
      "args": ["__DEDALO_ROOT__/fw/fw.mjs", "mcp"],
      "env": {}
    }
  }
}
```

O, tras `install.ps1`: `"command": "cetro", "args": ["mcp"]` si el host MCP resuelve el PATH.

## Verificación

```
node fw/fw.mjs mcp --json
node --test fw/test/mcp-server.test.mjs
```
