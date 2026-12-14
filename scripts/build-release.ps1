[CmdletBinding()]
param([switch]$Shortcut, [switch]$Launch)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $root
try {
    npm run tauri -- build
    if ($LASTEXITCODE -ne 0) { throw "Tauri build failed ($LASTEXITCODE)." }
    $release = New-Item -ItemType Directory -Path (Join-Path $root 'Release') -Force
    Copy-Item -LiteralPath 'src-tauri/target/release/yikim.exe' -Destination (Join-Path $release.FullName 'Yikim.exe') -Force
    Copy-Item -LiteralPath 'src-tauri/icons/icon.ico' -Destination (Join-Path $release.FullName 'Yikim.ico') -Force
    $installer = Get-ChildItem -LiteralPath 'src-tauri/target/release/bundle/nsis' -Filter '*-setup.exe' |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $installer) { throw 'Tauri did not produce an NSIS installer.' }
    Copy-Item -LiteralPath $installer.FullName -Destination (Join-Path $release.FullName 'Yikim-Setup.exe') -Force
    if ($Shortcut -or $Launch) { & (Join-Path $PSScriptRoot 'New-DesktopShortcut.ps1') -Launch:$Launch }
} finally {
    Pop-Location
}
