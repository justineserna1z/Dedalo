# register-sleep-task.ps1 - Registra tarea diaria de fw sleep en Task Scheduler.
# ASCII puro (PowerShell 5.1). Idempotente con /f.
# Uso: .\scripts\register-sleep-task.ps1 [-RepoRoot "C:\path\to\Dedalo"]
param(
    [string]$RepoRoot = (Split-Path $PSScriptRoot -Parent)
)

$fwScript = Join-Path $RepoRoot "fw\fw.mjs"
if (-not (Test-Path $fwScript)) {
    Write-Error "No se encontro fw.mjs en $fwScript"
    exit 1
}

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) {
    Write-Error "node no encontrado en PATH"
    exit 1
}

$taskName = "Dedalo-fw-sleep"
$action = New-ScheduledTaskAction -Execute $node -Argument "`"$fwScript`" sleep" -WorkingDirectory $RepoRoot
$trigger = New-ScheduledTaskTrigger -Daily -At "04:00"
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Write-Host "Tarea registrada: $taskName (diaria 04:00, StartWhenAvailable)"
Write-Host "  Comando: node $fwScript sleep"
Write-Host "  WorkingDirectory: $RepoRoot"
