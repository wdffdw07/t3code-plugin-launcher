param(
  [string]$OutPath = ""
)

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
$distDir = Join-Path $rootDir "dist"
$stageDir = Join-Path $distDir "payload-stage"
$payloadZip = Join-Path $distDir "payload.zip"
$icoPath = Join-Path $rootDir "assets\icon.ico"
$pngPath = Join-Path $rootDir "assets\icon.png"
$setupSrc = Join-Path $scriptDir "Setup.cs"

if (-not $OutPath) {
  $OutPath = Join-Path $distDir "T3-Plugin-Launcher-Setup.exe"
}

# 1. Build fresh native zero-Node T3 Plugin Launcher.exe first
$launcherExe = Join-Path $rootDir "T3 Plugin Launcher.exe"
& (Join-Path $rootDir "launcher\build-launcher.ps1") -OutPath $launcherExe
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 2. Stage portable payload and compress into payload.zip
New-Item -ItemType Directory -Force -Path $distDir | Out-Null
if (Test-Path $stageDir) { Remove-Item $stageDir -Recurse -Force }
if (Test-Path $payloadZip) { Remove-Item $payloadZip -Force }
New-Item -ItemType Directory -Force -Path $stageDir | Out-Null

Copy-Item $launcherExe, (Join-Path $rootDir "LICENSE"), (Join-Path $rootDir "README.md"), (Join-Path $rootDir "package.json") $stageDir\
foreach ($folder in @("runtime", "plugins", "host", "assets", "web", "scripts", "demo")) {
  Copy-Item -Recurse (Join-Path $rootDir $folder) (Join-Path $stageDir $folder)
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($stageDir, $payloadZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)

# 3. Compile single-file WPF Installer EXE embedding payload.zip + icon.png!
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$fw = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319"
$wpf = Join-Path $fw "WPF"

$cscArgs = @(
  "/nologo",
  "/target:winexe",
  "/utf8output",
  "/optimize+",
  "/r:$wpf\PresentationCore.dll",
  "/r:$wpf\PresentationFramework.dll",
  "/r:$wpf\WindowsBase.dll",
  "/r:$fw\System.Xaml.dll",
  "/r:$fw\System.Web.Extensions.dll",
  "/r:$fw\System.Windows.Forms.dll",
  "/r:$fw\System.IO.Compression.dll",
  "/r:$fw\System.IO.Compression.FileSystem.dll",
  "/resource:$payloadZip,payload.zip",
  "/resource:$pngPath,icon.png",
  "/win32icon:$icoPath",
  "/out:$OutPath",
  $setupSrc
)

& $csc @cscArgs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Remove-Item $stageDir -Recurse -Force
Remove-Item $payloadZip -Force

$item = Get-Item $OutPath
Write-Host ("[T3 Plugin Launcher] Built single-file installer: {0} ({1:N1} KB)" -f $item.FullName, ($item.Length / 1KB)) -ForegroundColor Green
