# install.ps1 - Instala el comando global 'cetro' apuntando a ESTE clon de Dedalo.
# Cierra el bug real encontrado en la investigacion de ARCH-06: los shims
# anteriores tenian la ruta de Dedalo hardcodeada a una sola maquina.
# NOTA: ASCII puro (sin tildes/rayas) porque PowerShell 5.1 mal-interpreta
# UTF-8 sin BOM al parsear .ps1 como codigo -- mismo motivo que
# sync-agents.ps1/init-project.ps1.
# Idempotente: seguro de re-correr (para dogfooding o para actualizar shims
# tras mover el clon de carpeta).
# Uso: .\install.ps1 [-BinDir "C:\Users\tu-usuario\bin"]
param(
    [string]$BinDir = (Join-Path $env:USERPROFILE "bin")
)

function Write-Utf8NoBom {
    param([string]$Path, [string]$Content)
    $enc = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Content, $enc)
}

$ok = $true
Write-Host "=== Instalando cetro (Dedalo) ==="

# 1. Resolver la ruta REAL de este clon (no hardcodeada, se calcula ahora)
$dedaloRoot = Split-Path $PSScriptRoot -Parent
$fwScript = Join-Path $dedaloRoot "fw\fw.mjs"
if (-not (Test-Path $fwScript)) {
    Write-Error "No se encontro fw\fw.mjs en $dedaloRoot -- corre este script desde Dedalo\scripts\"
    exit 1
}
Write-Host "  Dedalo detectado en: $dedaloRoot"

# 2. Verificar Node >= 22.5
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Error "Node.js no encontrado en el PATH. Instala Node >= 22.5 (https://nodejs.org) y reintenta."
    exit 1
}
$nodeVerRaw = (& node --version) -replace '^v', ''
$nodeVerParts = $nodeVerRaw.Split('.') | ForEach-Object { [int]$_ }
$nodeOk = ($nodeVerParts[0] -gt 22) -or ($nodeVerParts[0] -eq 22 -and $nodeVerParts[1] -ge 5)
if (-not $nodeOk) {
    Write-Warning "Node $nodeVerRaw detectado -- se requiere >= 22.5 (node:sqlite). Puede fallar."
    $ok = $false
} else {
    Write-Host "  Node $nodeVerRaw OK"
}

# 3. Crear el directorio bin si falta
if (-not (Test-Path $BinDir)) {
    New-Item -ItemType Directory -Force $BinDir | Out-Null
    Write-Host "  + $BinDir creado"
}

# 4. Generar los shims CON LA RUTA RESUELTA de este clon (nunca hardcodeada)
$fwScriptForward = $fwScript.Replace('\', '/')
$cmdContent = "@echo off`r`nnode `"$fwScript`" %*`r`n"
Write-Utf8NoBom (Join-Path $BinDir "cetro.cmd") $cmdContent
Write-Host "  + cetro.cmd -> $fwScript"

$bashContent = "#!/usr/bin/env bash`nexec node `"$fwScriptForward`" `"`$@`"`n"
Write-Utf8NoBom (Join-Path $BinDir "cetro") $bashContent
Write-Host "  + cetro (bash) -> $fwScriptForward"

# 5. Agregar BinDir al PATH de usuario si falta (idempotente)
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($userPath -notlike "*$BinDir*") {
    $newPath = if ($userPath) { "$userPath;$BinDir" } else { $BinDir }
    [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
    Write-Host "  + $BinDir agregado al PATH de usuario (abre una terminal nueva para verlo)"
} else {
    Write-Host "  = $BinDir ya estaba en el PATH de usuario"
}

# 6. Smoke test: correr cetro con la ruta absoluta (no depende del PATH todavia)
Write-Host ""
Write-Host "=== Verificando instalacion ==="
$cmdPath = Join-Path $BinDir "cetro.cmd"
& cmd /c "`"$cmdPath`" status" 2>&1 | Select-Object -First 10
$smokeExit = $LASTEXITCODE
if ($smokeExit -eq 0) {
    Write-Host ""
    Write-Host "cetro instalado correctamente. Abre una terminal NUEVA y prueba: cetro status"
} else {
    Write-Warning "El smoke test devolvio codigo $smokeExit -- revisa el output arriba."
    $ok = $false
}

if (-not $ok) { exit 1 }
