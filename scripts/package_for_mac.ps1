Param(
    [string]$Output = "dist/BaseballScoreKeeper-MacBuild.zip"
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $root

if (-not (Test-Path $root)) {
    Write-Host "Project root not found." -ForegroundColor Red
    exit 1
}

$exclude = @(
    ".git",
    ".idea",
    ".venv",
    "venv",
    "node_modules",
    "build",
    "dist",
    "__pycache__"
)

$temp = Join-Path $env:TEMP ("baseball-app-mac-" + [guid]::NewGuid().ToString())
New-Item -ItemType Directory -Force -Path $temp | Out-Null

Get-ChildItem -Path $root -Force | ForEach-Object {
    if ($exclude -notcontains $_.Name) {
        Copy-Item -Recurse -Force -Path $_.FullName -Destination $temp
    }
}

$destDir = Split-Path -Parent $Output
if ($destDir -and -not (Test-Path $destDir)) {
    New-Item -ItemType Directory -Force -Path $destDir | Out-Null
}

if (Test-Path $Output) {
    Remove-Item -Force $Output
}

Compress-Archive -Path (Join-Path $temp "*") -DestinationPath $Output
Remove-Item -Recurse -Force $temp

Write-Host "Created: $Output"
