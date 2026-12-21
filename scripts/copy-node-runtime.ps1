# copy-node-runtime.ps1
# Копирует текущий node.exe в runtime\ — для запуска игры на ПК без Node.js.
# Обновили Node на машине разработки — запустите скрипт ещё раз.

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$runtimeDir = Join-Path $root "runtime"

$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
$nodePath = if ($nodeCommand) { $nodeCommand.Source } else { $null }
if (-not $nodePath) {
    Write-Host "[ОШИБКА] node не найден в PATH" -ForegroundColor Red
    exit 1
}

$nodeVersion = & node --version
New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
Copy-Item $nodePath (Join-Path $runtimeDir "node.exe") -Force

$runtimeExe = Get-Item (Join-Path $runtimeDir "node.exe")
$sizeMb = [math]::Round($runtimeExe.Length / 1MB, 1)
Write-Host "OK: $nodeVersion скопирован в runtime\node.exe ($sizeMb МБ)" -ForegroundColor Green
