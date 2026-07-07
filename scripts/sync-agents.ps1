# sync-agents.ps1 — Genera AGENTS.md desde CLAUDE.md (fuente única).
# Evita el anti-patrón detectado en la auditoría 2026-07-06: AGENTS.md que derivan.
# Uso: .\sync-agents.ps1 -ProjectPath "C:\...\MiProyecto"
param(
    [Parameter(Mandatory = $true)][string]$ProjectPath
)

$claude = Join-Path $ProjectPath "CLAUDE.md"
if (-not (Test-Path $claude)) { Write-Error "No hay CLAUDE.md en $ProjectPath"; exit 1 }

$content = Get-Content $claude -Raw
$header = @"
<!-- GENERADO desde CLAUDE.md por sync-agents.ps1 el $(Get-Date -Format 'yyyy-MM-dd HH:mm'). NO EDITAR A MANO. -->
<!-- Dirigido a agentes ejecutores (Codex, claude -p, Cursor). -->

# AGENTS.md

> Antes de commitear: ``npx tsc --noEmit`` + tests del área afectada, desde la app afectada.
> Prompts delegados: seguir docs/codex-prompts/TEMPLATE.md. Protocolo de error: 3 intentos y detenerse.

"@

# El cuerpo es el CLAUDE.md completo — una sola fuente, cero deriva.
($header + $content) | Out-File (Join-Path $ProjectPath "AGENTS.md") -Encoding utf8
Write-Host "AGENTS.md regenerado desde CLAUDE.md en $ProjectPath"
