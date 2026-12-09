# blender-hold.ps1 - start a headless Blender with the rust-blender-mcp bridge, listening on loopback TCP only.
# Deployed to D:\GameDev\tools\blender-hold.ps1 and run over ssh by the Mac wrapper `desktop-blender`
# (ssh -L <port>:127.0.0.1:<port> desktop-agent 'powershell -File ...blender-hold.ps1 -Port <port>').
# Blender dies with the ssh session (job object) and the bridge exits by itself when its last client leaves,
# so the GPU is released as soon as the Mac side is done. ASCII only: PowerShell 5.1 reads CP949.
#
# Output (stdout): "READY <pid> <instance-file>" once the bridge is up. The token stays in the instance file;
# this script never prints it.
# Exit codes: 3 no Blender, 4 no bridge library, 5 Blender exited early, 6 bridge start timeout,
#             7 port busy, 8 Blender older than 4.2.
param(
  [int]$Port = 19876,
  [string]$Blender = "",
  [string]$Work = "D:\GameDev\blender-mcp",
  [int]$StartTimeoutSec = 90
)
$ErrorActionPreference = "Continue"

function Find-Blender {
  if ($Blender -and (Test-Path $Blender)) { return $Blender }
  if ($env:BLENDER_PATH -and (Test-Path $env:BLENDER_PATH)) { return $env:BLENDER_PATH }
  $c = @()
  $c += Get-ChildItem "D:\GameDev\tools\blender*\blender.exe" -ErrorAction SilentlyContinue
  $c += Get-ChildItem "C:\Program Files\Blender Foundation\Blender *\blender.exe" -ErrorAction SilentlyContinue
  $best = $c | Sort-Object FullName -Descending | Select-Object -First 1
  if ($best) { return $best.FullName }
  return $null
}

$blenderExe = Find-Blender
if (-not $blenderExe) { Write-Host "NO_BLENDER"; exit 3 }

$verLine = (& $blenderExe --version 2>$null | Select-Object -First 1)
if ($verLine -match "Blender (\d+)\.(\d+)") {
  if (([int]$Matches[1] * 100 + [int]$Matches[2]) -lt 402) { Write-Host "BLENDER_TOO_OLD $verLine"; exit 8 }
}

$dll = Get-ChildItem "$Work\bin\bmcp_bridge.dll" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $dll) { Write-Host "NO_BRIDGE"; exit 4 }

# Blender imports the bridge as a Python extension module: .pyd copy of the dll, next to a tiny serve script.
$bridgeDir = "$Work\bridge"
New-Item -ItemType Directory -Force $bridgeDir | Out-Null
try { Copy-Item $dll.FullName "$bridgeDir\bmcp_bridge.pyd" -Force -ErrorAction Stop } catch { if (-not (Test-Path "$bridgeDir\bmcp_bridge.pyd")) { throw } }
$bridgePy = $bridgeDir.Replace("\", "/")
$script = "$Work\serve.py"
$py = "import sys`nsys.path.insert(0, r'$bridgePy')`nimport bmcp_bridge`nbmcp_bridge.serve_forever()`n"
[System.IO.File]::WriteAllText($script, $py, (New-Object System.Text.UTF8Encoding($false)))

$listening = $false
try { $c = New-Object System.Net.Sockets.TcpClient; $c.Connect("127.0.0.1", $Port); $listening = $true; $c.Close() } catch { }
if ($listening) { Write-Host "PORT_BUSY $Port"; exit 7 }

# One GPU user at a time: free the image generation server's VRAM first (it reloads on its next request).
$ig = "D:\GameDev\imagegen\ig.cmd"
if (Test-Path $ig) { & cmd /c "`"$ig`" unload" 2>&1 | Out-Null }

$out = "$Work\_out"
New-Item -ItemType Directory -Force $out | Out-Null
$env:BMCP_TCP_LISTEN = "127.0.0.1:$Port"
$p = Start-Process $blenderExe -ArgumentList @("--background", "--factory-startup", "--python-exit-code", "1", "--python", $script) `
  -RedirectStandardOutput "$out\blender.log" -RedirectStandardError "$out\blender.err" -PassThru

$inst = "$env:LOCALAPPDATA\rust-blender-mcp\instances\$($p.Id).json"
$t = 0
while (-not (Test-Path $inst) -and -not $p.HasExited -and $t -lt $StartTimeoutSec) { Start-Sleep -Milliseconds 500; $t += 0.5 }
if ($p.HasExited) { Write-Host "BLENDER_EXITED $($p.ExitCode)"; exit 5 }
if (-not (Test-Path $inst)) { Stop-Process -Id $p.Id -Force; Write-Host "BRIDGE_TIMEOUT"; exit 6 }

Write-Host "READY $($p.Id) $inst"
try { $p.WaitForExit() } finally { if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force } }
