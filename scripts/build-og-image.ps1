# Regenerates og-image.png (1200x630):
#   1. takes a fresh 1800x1125 screenshot of the app (index.html) with demo data;
#   2. renders scripts/og-image.html with that screenshot.
# Requires Chrome or Edge installed.
# Usage: powershell -ExecutionPolicy Bypass -File scripts\build-og-image.ps1
$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectDir = Split-Path -Parent $scriptDir
$srcHtml = Join-Path $scriptDir 'og-image.html'
$appHtml = Join-Path $projectDir 'index.html'
$fallbackPreview = Join-Path $projectDir 'preview.png'
$outPng = Join-Path $projectDir 'og-image.png'

$browserCandidates = @(
  'C:\Program Files\Google\Chrome\Application\chrome.exe',
  'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
  'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
  'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
)
$browser = $browserCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Chrome or Edge not found.' }

Add-Type -AssemblyName System.Drawing
$tmpRoot = Join-Path $env:TEMP ('yearmetry-og-' + [guid]::NewGuid().ToString('N'))
$tmpScripts = Join-Path $tmpRoot 'scripts'
$tmpProfile = Join-Path $tmpRoot 'profile'
New-Item -ItemType Directory -Force -Path $tmpScripts, $tmpProfile | Out-Null
Copy-Item $srcHtml (Join-Path $tmpScripts 'og-image.html')

function Invoke-HeadlessShot([string]$uri, [string]$output, [int]$width, [int]$height, [int]$budgetMs) {
  $shotArgs = @(
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--force-device-scale-factor=1', ('--window-size=' + $width + ',' + $height),
    ('--virtual-time-budget=' + $budgetMs),
    ('--user-data-dir="' + $tmpProfile + '"'),
    ('--screenshot="' + $output + '"'),
    $uri
  )
  $proc = Start-Process -FilePath $browser -ArgumentList $shotArgs -Wait -PassThru -WindowStyle Hidden
  return ($proc.ExitCode -eq 0 -and (Test-Path $output))
}

try {
  # 1. Свежий скриншот приложения для правой части OG-картинки.
  $freshPreview = Join-Path $tmpRoot 'preview.png'
  $appUri = ([System.Uri]::new($appHtml)).AbsoluteUri
  $ok = $false
  try { $ok = Invoke-HeadlessShot $appUri $freshPreview 1800 1125 6000 } catch { $ok = $false }
  if (-not $ok) { Copy-Item $fallbackPreview $freshPreview }

  # 2. Рендер самой OG-картинки.
  $ogUri = ([System.Uri]::new((Join-Path $tmpScripts 'og-image.html'))).AbsoluteUri
  $ogOk = Invoke-HeadlessShot $ogUri $outPng 1200 630 1500
  if (-not $ogOk) { throw 'Browser failed to render og-image.png.' }

  $img = [System.Drawing.Image]::FromFile($outPng)
  Write-Output "OG image written: $outPng ($($img.Width) x $($img.Height), $((Get-Item $outPng).Length) bytes)"
  $img.Dispose()
} finally {
  Remove-Item -Recurse -Force $tmpRoot -ErrorAction SilentlyContinue
}
