# Happy path OSS — máquina Windows limpia

> Checklist binario para v0.1. Spec: `docs/specs/OSS-02-happy-path-clean-machine.md`.
> **No requiere** cuenta Memphigram, Engram cloud ni API keys de proveedores.
> Ollama es **recomendado** (embeddings); sin Ollama, lecciones usan FTS5.

## Prerrequisitos

| Requisito | Notas |
|---|---|
| Windows 10/11 + PowerShell 5.1+ | [ARCH-01] Windows-first |
| Node.js ≥ 22.5 | Idealmente 24 (`node:sqlite`) |
| Git | Para clone e `init-project` |
| Ollama (opcional) | `embeddinggemma` para embeddings; sin él `doctor` degrada, no crashea |

## Checklist (8/8)

Corré desde un clon fresco del repo (o VM / otro usuario Windows).

| # | Paso | Comando / acción | Éxito |
|---|---|---|---|
| 1 | Clone | `git clone <url-dedalo>` → existe `fw/fw.mjs` | ☐ |
| 2 | Node | `node -v` ≥ 22.5 | ☐ |
| 3 | Install CLI | `cd scripts; .\install.ps1` → nueva shell → `cetro status` | ☐ |
| 4 | Doctor | `cetro doctor --json` → `ok:true` **o** degradación documentada (sin Ollama: warn embed, exit ≠ 3) | ☐ |
| 5 | Lesson add | `cetro lesson-add --kind pattern "smoke oss"` | ☐ |
| 6 | Lesson search | `cetro lessons-search "smoke oss"` incluye el texto | ☐ |
| 7 | Task cycle | `cetro task-start --task OSS-smoke` luego `cetro task-close --task OSS-smoke --tipo test --clase mecanica --modelo local --resultado aprobado --dur 1 --est 1` | ☐ |
| 8 | Consumer project | `.\init-project.ps1 -ProjectPath <tmp>`; `.\sync-agents.ps1 -ProjectPath <tmp>` → existen `CLAUDE.md` y `AGENTS.md` | ☐ |

### Notas de paso 3

- `install.ps1` resuelve la ruta de **este** clon (no hardcodea un usuario).
- Default: `%USERPROFILE%\bin` en el PATH de usuario. Abrí una **terminal nueva**.
- Alternativa sin PATH: `node <clon>\fw\fw.mjs status`.

### Notas de pasos 5–7 (DB aislada, opcional)

Para no mezclar con tu `fw.db` real:

```powershell
$env:FW_DATA_DIR = "$env:TEMP\dedalo-smoke"
node fw/fw.mjs init --root $env:FW_DATA_DIR
# luego lesson-add / lessons-search / task-* con --root $env:FW_DATA_DIR
# o cetro si el shim apunta al clon y exportás FW_DATA_DIR
```

### Paso 8 — MCP generado

`init-project` copia `templates/mcp.base.json` con placeholders `__*_BIN__`.
Eso es intencional (OSS-04): rellená rutas locales o borrá servidores que no uses.
No es fallo del happy path.

## Registro de corridas

| Fecha | Entorno | Resultado | Notas |
|---|---|---|---|
| 2026-07-19 | Máquina del autor (no VM limpia) | **8/8** | Node v24.14; `install` ya presente; doctor 6/6 ok; lesson/search/task con `FW_DATA_DIR` temporal; init+sync en `%TEMP%` → AGENTS.md+CLAUDE.md | |
| 2026-07-28 | Usuario Windows nuevo (`cetro-smoke`, sin PATH previo) — alternativa a VM (Home no soporta Hyper-V) | **8/8** | Node v24.14; install crea `cetro.cmd`+PATH; doctor `ok:false` solo por Ollama/embed (warn, degradación documentada); lesson-add/search/task-start/task-close ok; init-project+sync-agents en `C:\dedalo-smoke\consumer` → CLAUDE.md+AGENTS.md+GEMINI.md. Nota: `init-project.ps1` requiere que `-ProjectPath` ya exista (falla si no); no documentado en el checklist. | |

## Fallos conocidos / no-bloqueantes

- `node:sqlite` ExperimentalWarning — ruido, no fallo.
- Sin Ollama: embeddings ausentes; search por FTS5 sigue útil.
- Claim Memphigram `next_sprint_ticket` puede fallar si el sprint sigue en PLANIFICACION — irrelevante al CLI.

## Verificación mecánica (repo)

```powershell
node --test fw/test/*.test.mjs
Test-Path docs/HAPPY_PATH.md
# Instrucciones públicas sin path de un solo usuario:
# (templates, README, SPEC_PORTABILITY, este archivo)
```
