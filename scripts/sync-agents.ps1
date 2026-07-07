# sync-agents.ps1 - Genera AGENTS.md, .cursor/rules/framework.mdc y GEMINI.md desde CLAUDE.md.
# Evita el anti-patron detectado en la auditoria 2026-07-06: entrypoints que derivan.
# CLAUDE.md es la unica fuente editable a mano - los demas se regeneran siempre.
# NOTA: este script se mantiene en ASCII puro (sin tildes/rayas) porque
# PowerShell 5.1 mal-interpreta UTF-8 sin BOM al parsear .ps1 como codigo.
# NOTA 2 (bug real, sesion 2 de validacion cruzada, 2026-07-07): Out-File
# -Encoding utf8 en PowerShell 5.1 SIEMPRE agrega BOM, inconsistente con
# CLAUDE.md (sin BOM). Se usa WriteAllText con UTF8Encoding($false) para
# escribir UTF-8 real sin BOM, ya que "utf8NoBOM" no existe en 5.1.
# Uso: .\sync-agents.ps1 -ProjectPath "C:\...\MiProyecto"
param(
    [Parameter(Mandatory = $true)][string]$ProjectPath
)

function Write-Utf8NoBom {
    param([string]$Path, [string]$Content)
    $enc = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Content, $enc)
}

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
Write-Utf8NoBom (Join-Path $ProjectPath "AGENTS.md") ($agentsHeader + $content)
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
Write-Utf8NoBom (Join-Path $cursorDir "framework.mdc") ($cursorHeader + $content)
Write-Host "  + .cursor\rules\framework.mdc"

# --- GEMINI.md (Gemini CLI / Antigravity) ---
$geminiHeader = @"
<!-- GENERADO desde CLAUDE.md por sync-agents.ps1 el $stamp. NO EDITAR A MANO. -->

# GEMINI.md

"@
Write-Utf8NoBom (Join-Path $ProjectPath "GEMINI.md") ($geminiHeader + $content)
Write-Host "  + GEMINI.md"

Write-Host "`nEntrypoints regenerados desde CLAUDE.md en $ProjectPath"
