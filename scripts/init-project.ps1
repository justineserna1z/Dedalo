# init-project.ps1 - Instala el framework en un proyecto.
# NOTA: este script se mantiene en ASCII puro (sin tildes/rayas) porque
# PowerShell 5.1 mal-interpreta UTF-8 sin BOM al parsear .ps1 como codigo.
# El contenido generado (templates) si usa espanol correcto via -Encoding UTF8.
# Uso: .\init-project.ps1 -ProjectPath "C:\...\MiProyecto"
param(
    [Parameter(Mandatory = $true)][string]$ProjectPath
)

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
        (Get-Content (Join-Path $fw $src) -Raw -Encoding UTF8).Replace("[PROYECTO]", $name) |
            Out-File $dst -Encoding utf8
        Write-Host "  + $($copies[$src])"
    } else { Write-Host "  = $($copies[$src]) (ya existe, no tocado)" }
}

# 3. CLAUDE.md base solo si no existe
$claude = Join-Path $ProjectPath "CLAUDE.md"
if (-not (Test-Path $claude)) {
    (Get-Content (Join-Path $fw "templates\CLAUDE.base.md") -Raw -Encoding UTF8).Replace("[PROYECTO]", $name) |
        Out-File $claude -Encoding utf8
    Write-Host "  + CLAUDE.md"
} else { Write-Host "  = CLAUDE.md ya existe (fusionar a mano las secciones del framework)" }

# 4. .mcp.json con ruta .engram del proyecto
$mcp = Join-Path $ProjectPath ".mcp.json"
if (-not (Test-Path $mcp)) {
    $projFwd = $ProjectPath.Replace("\", "/")
    (Get-Content (Join-Path $fw "templates\mcp.base.json") -Raw -Encoding UTF8).Replace("__PROJECT_PATH__", $projFwd) |
        Out-File $mcp -Encoding utf8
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
"$fwVer $(Get-Date -Format 'yyyy-MM-dd')" | Out-File $ver -Encoding utf8
Write-Host "  + .framework\dedalo-version.txt ($fwVer)"

Write-Host "`nDedalo instalado en $name. Siguiente paso: .\sync-agents.ps1 -ProjectPath `"$ProjectPath`""
