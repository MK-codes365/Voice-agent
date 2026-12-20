# Starts a free Cloudflare Quick Tunnel exposing http://localhost:3000 over HTTPS
# so remote browsers can access the microphone (getUserMedia).
# Requires `cloudflared` (`winget install --id Cloudflare.cloudflared -e`)
# and the app already running via `corepack yarn start` (or `corepack yarn dev`).

$cloudflared = Get-Command cloudflared -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (-not $cloudflared) {
  $fallback = @(
    "C:\Program Files (x86)\cloudflared\cloudflared.exe",
    "C:\Program Files\cloudflared\cloudflared.exe"
  ) | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($fallback) {
    $cloudflared = $fallback
  } else {
    Write-Error "cloudflared is not installed. Run: winget install --id Cloudflare.cloudflared -e"
    exit 1
  }
}

Write-Host "Starting Cloudflare Quick Tunnel -> http://localhost:3000 ..."
Write-Host "Press Ctrl+C to stop sharing."
& $cloudflared tunnel --url http://localhost:3000
