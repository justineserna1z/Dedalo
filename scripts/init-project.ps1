# init-project.ps1 - Instala el framework en un proyecto.
# NOTA: este script se mantiene en ASCII puro (sin tildes/rayas) porque
# PowerShell 5.1 mal-interpreta UTF-8 sin BOM al parsear .ps1 como codigo.
# El contenido generado (templates) si usa espanol correcto via -Encoding UTF8.
# NOTA 2 (bug real, sesion 2 de validacion cruzada, 2026-07-07): Out-File
# -Encoding utf8 en PowerShell 5.1 SIEMPRE agrega BOM, inconsistente con los
# .md fuente (sin BOM). Se usa WriteAllText con UTF8Encoding($false) para
# escribir UTF-8 real sin BOM, ya que "utf8NoBOM" no existe en 5.1.
# Uso: .\init-project.ps1 -ProjectPath "C:\...\MiProyecto"
param(
    [Parameter(Mandatory = $true)][string]$ProjectPath
)

function Write-Utf8NoBom {
    param([string]$Path, [string]$Content)
    $enc = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Content, $enc)
}

$fw = Split-Path $PSScriptRoot -Parent
if (-not (Test-Path $ProjectPath)) { Write-Error "No existe: $ProjectPath"; exit 1 }
$name = Split-Path $ProjectPath -Leaf

# 1. Estructura docs
foreach ($d in @("docs\specs", "docs\codex-prompts", ".framework", ".claude\skills")) {
    New-Item -ItemType Directory -Force (Join-Path $ProjectPath $d) | Out-Null
}

# 2. Plantillas (no sobreescribir si ya existen)
$copies = @{
    "templates\DECISIONS_LOG.md"        = "docs\DECISIONS_LOG.md"
    "templates\INCIDENT_LOG.md"         = "docs\INCIDENT_LOG.md"
    "templates\SPEC_TEMPLATE.md"        = "docs\specs\SPEC_TEMPLATE.md"
    "templates\codex-prompt-template.md" = "docs\codex-prompts\TEMPLATE.md"
}
foreach ($src in $copies.Keys) {
    $dst = Join-Path $ProjectPath $copies[$src]
    if (-not (Test-Path $dst)) {
        $body = (Get-Content (Join-Path $fw $src) -Raw -Encoding UTF8).Replace("[PROYECTO]", $name)
        Write-Utf8NoBom $dst $body
        Write-Host "  + $($copies[$src])"
    } else { Write-Host "  = $($copies[$src]) (ya existe, no tocado)" }
}

# 3. CLAUDE.md base solo si no existe
$claude = Join-Path $ProjectPath "CLAUDE.md"
if (-not (Test-Path $claude)) {
    $body = (Get-Content (Join-Path $fw "templates\CLAUDE.base.md") -Raw -Encoding UTF8).Replace("[PROYECTO]", $name)
    Write-Utf8NoBom $claude $body
    Write-Host "  + CLAUDE.md"
} else { Write-Host "  = CLAUDE.md ya existe (fusionar a mano las secciones del framework)" }

# 4. .mcp.json con ruta .engram del proyecto
$mcp = Join-Path $ProjectPath ".mcp.json"
if (-not (Test-Path $mcp)) {
    $projFwd = $ProjectPath.Replace("\", "/")
    $body = (Get-Content (Join-Path $fw "templates\mcp.base.json") -Raw -Encoding UTF8).Replace("__PROJECT_PATH__", $projFwd)
    Write-Utf8NoBom $mcp $body
    Write-Host "  + .mcp.json"
} else { Write-Host "  = .mcp.json ya existe, no tocado" }

# 5. Skills (copia - actualizar re-ejecutando este script)
foreach ($s in @("flow", "module-audit", "spec-dev")) {
    $dst = Join-Path $ProjectPath ".claude\skills\$s"
    New-Item -ItemType Directory -Force $dst | Out-Null
    Copy-Item (Join-Path $fw "skills\$s\SKILL.md") (Join-Path $dst "SKILL.md") -Force
}
Write-Host "  + skills: flow, module-audit, spec-dev"

# 6. Marcador de version de Dedalo instalada (la telemetria vive en fw.db, no aqui)
$ver = Join-Path $ProjectPath ".framework\dedalo-version.txt"
$fwVer = Get-Content (Join-Path $fw "VERSION") -ErrorAction SilentlyContinue
if ($null -eq $fwVer) { $fwVer = "dev" }
Write-Utf8NoBom $ver "$fwVer $(Get-Date -Format 'yyyy-MM-dd')"
Write-Host "  + .framework\dedalo-version.txt ($fwVer)"

# 7. .gitignore: .framework/ es config LOCAL por maquina (data_dir apunta a
# %LOCALAPPDATA% de cada persona) -- NUNCA debe versionarse, o cada clon
# heredaria la ruta local de quien lo commiteo por error. Gap real
# encontrado 2026-07-08: no existia esta entrada en ningun proyecto.
# HANDOFF_SESSION.md (docs/SPEC_HANDOFF.md) es estado efimero de sesion --
# mismo motivo, nunca se versiona.
$gitignorePath = Join-Path $ProjectPath ".gitignore"
$ignoreLines = @(".framework/", "HANDOFF_SESSION.md")
$existing = if (Test-Path $gitignorePath) { Get-Content $gitignorePath -Raw -Encoding UTF8 } else { "" }
foreach ($ignoreLine in $ignoreLines) {
    if ($existing -notmatch [regex]::Escape($ignoreLine)) {
        $sep = if ($existing -and -not $existing.EndsWith("`n")) { "`n" } else { "" }
        $existing = $existing + $sep + "$ignoreLine`n"
        Write-Host "  + .gitignore ($ignoreLine agregado)"
    } else {
        Write-Host "  = .gitignore ya ignora $ignoreLine"
    }
}
Write-Utf8NoBom $gitignorePath $existing

Write-Host "`nDedalo instalado en $name. Siguiente paso: .\sync-agents.ps1 -ProjectPath `"$ProjectPath`""
