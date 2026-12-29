# Compile, upload and open the Serial Monitor for the Sentrics helmet.
#
#   cd D:\Helmet\firmware
#   .\flash.ps1                 # finds the XIAO by itself
#   .\flash.ps1 -Port COM7      # or name the port
#   .\flash.ps1 -CompileOnly    # just check that it builds
#   .\flash.ps1 -MonitorOnly    # just open the Serial Monitor
#
# Uses the libraries in .\libraries (your Arduino folder's path has Chinese
# characters, which the ESP32 compiler on Windows can't read).
param([string]$Port, [switch]$CompileOnly, [switch]$MonitorOnly)

$ErrorActionPreference = 'Stop'
$cli = 'C:\Program Files\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe'
$fqbn = 'esp32:esp32:XIAO_ESP32S3'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$sketch = Join-Path $here 'Sentrics_Helmet'
$libs = Join-Path $here 'libraries'

if (-not (Test-Path $cli)) { throw "arduino-cli not found at $cli. Install Arduino IDE 2." }

if (-not $MonitorOnly) {
  Write-Host "`n== Compiling ==" -ForegroundColor Cyan
  & $cli compile --fqbn $fqbn --libraries $libs $sketch
  if ($LASTEXITCODE -ne 0) { throw 'Compile failed (see above).' }
  if ($CompileOnly) { Write-Host 'Build OK.' -ForegroundColor Green; return }
}

if (-not $Port) {
  # Espressif USB vendor id 0x303A = the XIAO ESP32S3's own USB port.
  $ports = (& $cli board list --format json | ConvertFrom-Json).detected_ports
  $xiao = $ports | Where-Object { $_.port.properties.vid -eq '0x303A' } | Select-Object -First 1
  if (-not $xiao) {
    Write-Host 'XIAO not found. Plug it in with a DATA USB-C cable.' -ForegroundColor Yellow
    Write-Host 'If it still is not found: hold BOOT, tap RESET, release BOOT, then run this again.'
    $ports | ForEach-Object { Write-Host ('  seen: ' + $_.port.address + '  ' + $_.port.label) }
    exit 1
  }
  $Port = $xiao.port.address
}
Write-Host "Using port $Port" -ForegroundColor Cyan

if (-not $MonitorOnly) {
  Write-Host "`n== Uploading ==" -ForegroundColor Cyan
  & $cli upload -p $Port --fqbn $fqbn $sketch
  if ($LASTEXITCODE -ne 0) { throw 'Upload failed. Hold BOOT, tap RESET, release BOOT, and try again.' }
  Start-Sleep -Seconds 2
}

Write-Host "`n== Serial Monitor (115200). Type 'help' and Enter. Ctrl+C to quit ==" -ForegroundColor Cyan
& $cli monitor -p $Port -c baudrate=115200
