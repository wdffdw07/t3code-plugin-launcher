param(
  [int]$Port = 0,
  [string]$ExePath = "",
  [switch]$NoWatch
)

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
$hostPath = Join-Path $rootDir "host\host.mjs"
$configPath = Join-Path $rootDir "t3-plugin-launcher.config.json"

$cfg = $null
if (Test-Path $configPath) {
  $cfg = Get-Content -Path $configPath -Raw -Encoding UTF8 | ConvertFrom-Json
}

# Precedence: CLI -Port > env T3_PLUGIN_PORT > t3-plugin-launcher.config.json > 9229
if ($Port -eq 0) {
  if ($env:T3_PLUGIN_PORT) {
    $Port = [int]$env:T3_PLUGIN_PORT
  } elseif ($env:T3_PLUS_PORT) {
    $Port = [int]$env:T3_PLUS_PORT
  } elseif ($cfg -and $null -ne $cfg.port) {
    $Port = [int]$cfg.port
  } else {
    $Port = 9229
  }
}

if ($Port -lt 1 -or $Port -gt 65535) {
  Write-Error "Invalid port $Port (must be 1-65535)."
  exit 1
}

function Probe-CdpEndpoint {
  param([int]$CheckPort)
  try {
    $info = Invoke-RestMethod -Uri "http://127.0.0.1:$CheckPort/json/version" -TimeoutSec 2
    $ua = "$($info.'User-Agent') $($info.Browser)"
    if ($ua -match "Electron|T3 Code") { return "t3" }
    return "conflict"
  } catch {
    return "none"
  }
}

$probe = Probe-CdpEndpoint -CheckPort $Port
if ($probe -eq "conflict") {
  Write-Error "Port $Port is occupied by a non-T3 browser/app. Choose another port via -Port, T3_PLUGIN_PORT, or t3-plugin-launcher.config.json."
  exit 1
}

if ($probe -eq "none") {
  if (-not $ExePath -and $env:T3_CODE_EXE) {
    $ExePath = $env:T3_CODE_EXE
  } elseif (-not $ExePath -and $cfg -and $cfg.exePath) {
    $ExePath = [string]$cfg.exePath
  }

  if ($ExePath -and -not [System.IO.Path]::IsPathRooted($ExePath)) {
    $ExePath = [System.IO.Path]::GetFullPath((Join-Path $rootDir $ExePath))
  }

  if (-not $ExePath) {
    $candidates = @(
      (Join-Path $env:LOCALAPPDATA "Programs\t3code\T3 Code (Beta).exe"),
      (Join-Path $env:LOCALAPPDATA "Programs\t3code\T3 Code.exe"),
      (Join-Path $env:ProgramFiles "t3code\T3 Code (Beta).exe"),
      (Join-Path $env:ProgramFiles "t3code\T3 Code.exe")
    )
    $ExePath = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
  }

  if (-not $ExePath -or -not (Test-Path $ExePath)) {
    Write-Error "T3 Code Desktop executable not found. Pass -ExePath, set T3_CODE_EXE, or configure exePath in t3-plugin-launcher.config.json."
    exit 1
  }

  $fullTarget = [System.IO.Path]::GetFullPath($ExePath)
  $expectedName = [System.IO.Path]::GetFileNameWithoutExtension($ExePath)
  $existing = Get-Process -ErrorAction SilentlyContinue | Where-Object {
    $matchPath = $false
    try {
      if ($_.MainModule.FileName) {
        $matchPath = ([System.IO.Path]::GetFullPath($_.MainModule.FileName) -ieq $fullTarget)
      }
    } catch {}
    $matchPath -or ($_.ProcessName -ieq $expectedName)
  }

  if ($existing) {
    Write-Warning "T3 Code Desktop is already running without debug port $Port."
    Write-Host "Please quit T3 Code completely (including the system tray icon) and run again." -ForegroundColor Yellow
    exit 1
  }

  Write-Host "[T3 Plugin Launcher] Launching T3 Code Desktop on CDP port $Port..." -ForegroundColor Cyan
  Start-Process -FilePath $ExePath -ArgumentList "--remote-debugging-port=$Port"
} else {
  Write-Host "[T3 Plugin Launcher] Attaching to running T3 Code on port $Port..." -ForegroundColor Cyan
}

$nodeArgs = @($hostPath, "--port", "$Port")
if (-not $NoWatch) {
  $nodeArgs += "--watch"
}

& node @nodeArgs
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}
