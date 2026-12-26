# Regenerates articles/habr-cover.png (780x440) from scripts/habr-cover.html + preview.png.
# Requires Chrome or Edge installed.
# Usage: powershell -ExecutionPolicy Bypass -File scripts\build-habr-cover.ps1
$ErrorActionPreference = 'Stop'
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectDir = Split-Path -Parent $scriptDir
$srcHtml = Join-Path $scriptDir 'habr-cover.html'
$srcPreview = Join-Path $projectDir 'preview.png'
$outPng = Join-Path $projectDir 'articles\habr-cover.png'

$browserCandidates = @(
  'C:\Program Files\Google\Chrome\Application\chrome.exe',
  'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
  'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
  'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
)
$browser = $browserCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) { throw 'Chrome or Edge not found.' }

$tmpRoot = Join-Path $env:TEMP ('yearmetry-cover-' + [guid]::NewGuid().ToString('N'))
$tmpScripts = Join-Path $tmpRoot 'scripts'
$tmpProfile = Join-Path $tmpRoot 'profile'
New-Item -ItemType Directory -Force -Path $tmpScripts, $tmpProfile, (Split-Path -Parent $outPng) | Out-Null
Copy-Item $srcHtml (Join-Path $tmpScripts 'habr-cover.html')
Copy-Item $srcPreview (Join-Path $tmpRoot 'preview.png')

try {
  $uri = ([System.Uri]::new((Join-Path $tmpScripts 'habr-cover.html'))).AbsoluteUri
  $args = @(
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--force-device-scale-factor=1', '--window-size=780,440',
    ('--user-data-dir="' + $tmpProfile + '"'),
    ('--screenshot="' + $outPng + '"'),
    $uri
  )
  $proc = Start-Process -FilePath $browser -ArgumentList $args -Wait -PassThru -WindowStyle Hidden
  if ($proc.ExitCode -ne 0 -or -not (Test-Path $outPng)) { throw "Browser failed to render cover (exit $($proc.ExitCode))." }

  Add-Type -AssemblyName System.Drawing
  $img = [System.Drawing.Image]::FromFile($outPng)
  Write-Output "Habr cover written: $outPng ($($img.Width) x $($img.Height), $((Get-Item $outPng).Length) bytes)"
  $img.Dispose()
} finally {
  Remove-Item -Recurse -Force $tmpRoot -ErrorAction SilentlyContinue
}
