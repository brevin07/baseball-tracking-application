Param(
    [string]$OutputDir = "dist"
)

$ErrorActionPreference = "Stop"

$iconPath = "assets/icons/app.ico"
$assetPath = "assets/game_dashboard_updated.html"

if (-not (Test-Path $iconPath)) {
    Write-Host "Icon not found at $iconPath" -ForegroundColor Red
    exit 1
}

if (-not (Test-Path $assetPath)) {
    Write-Host "Asset not found at $assetPath" -ForegroundColor Red
    exit 1
}

pyinstaller --onefile --name BaseballScoreKeeper `
    --icon $iconPath `
    --add-data "$assetPath;assets" `
    --distpath $OutputDir `
    main.py
