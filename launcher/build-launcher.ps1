param(
  [string]$OutPath = ""
)

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
$csSrc = Join-Path $scriptDir "Launcher.cs"
$icoPath = Join-Path $rootDir "assets\icon.ico"

if (-not $OutPath) {
  $OutPath = Join-Path $rootDir "T3 Plugin Launcher.exe"
}

$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$wpf = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\WPF"
$xaml = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\System.Xaml.dll"
$webExt = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\System.Web.Extensions.dll"

if (-not (Test-Path $csc)) {
  Write-Error "Built-in .NET Framework C# compiler not found at: $csc"
  exit 1
}

$cscArgs = @(
  "/nologo",
  "/target:winexe",
  "/utf8output",
  "/optimize+",
  "/r:$wpf\PresentationCore.dll",
  "/r:$wpf\PresentationFramework.dll",
  "/r:$wpf\WindowsBase.dll",
  "/r:$xaml",
  "/r:$webExt",
  "/out:$OutPath"
)

if (Test-Path $icoPath) {
  $cscArgs += "/win32icon:$icoPath"
}

$cscArgs += $csSrc

& $csc @cscArgs
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

Write-Host "[T3 Plugin Launcher] Built launcher: $OutPath" -ForegroundColor Green
