param(
  [string]$ShortcutPath = ""
)

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
$exePath = Join-Path $rootDir "T3 Plugin Launcher.exe"

if (-not (Test-Path $exePath)) {
  & (Join-Path $scriptDir "build-launcher.ps1")
}

if (-not $ShortcutPath) {
  $ShortcutPath = Join-Path ([Environment]::GetFolderPath("Desktop")) "T3 Plugin Launcher.lnk"
}

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($ShortcutPath)
$shortcut.TargetPath = $exePath
$shortcut.WorkingDirectory = $rootDir
$shortcut.Description = "Launch T3 Code Desktop with T3 Code Plugin Launcher"
$shortcut.IconLocation = "$exePath,0"
$shortcut.Save()

Write-Host "[T3 Plugin Launcher] Created shortcut: $ShortcutPath" -ForegroundColor Green
