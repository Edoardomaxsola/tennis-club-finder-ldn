# Refreshes tennis court availability, then rebuilds the site data.
# Intended to be run on a timer via Windows Task Scheduler.
#
# Steps: ensure Chrome (with remote debugging) is up -> scrape availability
#        for the chosen date -> rebuild site/data.json.
#
# One-off setup for the venue list (slugs + coords) is NOT run here because it
# is slow and rarely changes — run these manually when needed:
#   npm run discover
#   npm run geocode

param(
  [string]$Date = (Get-Date).ToString('yyyy-MM-dd'),
  [int]$Port = 9222
)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$profileDir = 'C:\Users\LorenzoSola\chrome-cdp'

# Start Chrome with remote debugging if the port isn't already listening.
$up = Test-NetConnection -ComputerName localhost -Port $Port -WarningAction SilentlyContinue
if (-not $up.TcpTestSucceeded) {
  Write-Host "Starting Chrome with remote debugging on $Port..."
  Start-Process $chrome "--remote-debugging-port=$Port --user-data-dir=`"$profileDir`""
  Start-Sleep -Seconds 6
}

Write-Host "Scraping availability for $Date..."
node src/availability-all.js $Date

Write-Host "Rebuilding site data..."
node src/build-site.js $Date

Write-Host "Done. Serve with: npm run serve"
