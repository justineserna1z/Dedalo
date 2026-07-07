# sync-agents.ps1 - Genera AGENTS.md, .cursor/rules/framework.mdc y GEMINI.md desde CLAUDE.md.
# Evita el anti-patron detectado en la auditoria 2026-07-06: entrypoints que derivan.
# CLAUDE.md es la unica fuente editable a mano - los demas se regeneran siempre.
# NOTA: este script se mantiene en ASCII puro (sin tildes/rayas) porque
# PowerShell 5.1 mal-interpreta UTF-8 sin BOM al parsear .ps1 como codigo.
# Uso: .\sync-agents.ps1 -ProjectPath "C:\...\MiProyecto"
param(
    [Parameter(Mandatory = $true)][string]$ProjectPath
)

$claude = Join-Path $ProjectPath "CLAUDE.md"
if (-not (Test-Path $claude)) { Write-Error "No hay CLAUDE.md en $ProjectPath"; exit 1 }

$content = Get-Content $claude -Raw -Encoding UTF8
$stamp = Get-Date -Format 'yyyy-MM-dd HH:mm'

# --- AGENTS.md (Codex CLI, opencode, Antigravity, claude -p) ---
$agentsHeader = @"
<!-- GENERADO desde CLAUDE.md por sync-agents.ps1 el $stamp. NO EDITAR A MANO. -->
<!-- Dirigido a agentes ejecutores (Codex, claude -p, opencode, Antigravity). -->

# AGENTS.md

> Antes de commitear: ``npx tsc --noEmit`` + tests del area afectada, desde la app afectada.
> Prompts delegados: seguir docs/codex-prompts/TEMPLATE.md. Protocolo de error: 3 intentos y detenerse.

"@
($agentsHeader + $content) | Out-File (Join-Path $ProjectPath "AGENTS.md") -Encoding utf8
Write-Host "  + AGENTS.md"

# --- .cursor/rules/framework.mdc (Cursor) ---
$cursorDir = Join-Path $ProjectPath ".cursor\rules"
New-Item -ItemType Directory -Force $cursorDir | Out-Null
$cursorHeader = @"
---
description: Reglas de Dedalo - GENERADO desde CLAUDE.md por sync-agents.ps1 el $stamp. NO EDITAR A MANO.
alwaysApply: true
---

"@
($cursorHeader + $content) | Out-File (Join-Path $cursorDir "framework.mdc") -Encoding utf8
Write-Host "  + .cursor\rules\framework.mdc"

# --- GEMINI.md (Gemini CLI / Antigravity) ---
$geminiHeader = @"
<!-- GENERADO desde CLAUDE.md por sync-agents.ps1 el $stamp. NO EDITAR A MANO. -->

# GEMINI.md

"@
($geminiHeader + $content) | Out-File (Join-Path $ProjectPath "GEMINI.md") -Encoding utf8
Write-Host "  + GEMINI.md"

Write-Host "`nEntrypoints regenerados desde CLAUDE.md en $ProjectPath"
