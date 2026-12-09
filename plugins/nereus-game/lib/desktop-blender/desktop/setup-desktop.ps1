# setup-desktop.ps1 - one-time desktop setup for desktop-blender. Runs as claude-agent (no admin). ASCII only.
# Installs portable Blender (official zip, sha256-checked) and rust-blender-mcp v0.5.5 (GitHub release zip,
# sha256-checked), adds the Blender extension, runs doctor. Safe to re-run: finished steps are skipped.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File D:\GameDev\tools\setup-desktop.ps1
$ErrorActionPreference = "Stop"
$BlenderVer = "4.5.17"
$BlenderSha = "282b9bfc14065d6341c0d70d83992f80bde09d99e0099bff260c94bbec93803d"
$BlenderUrl = "https://download.blender.org/release/Blender4.5/blender-$BlenderVer-windows-x64.zip"
$McpVer = "0.5.5"
$McpSha = "198bd78e625f1daf14a9ffb34d6f8d6f6365b4c025356a1f6196abb02b4eb036"
$McpUrl = "https://github.com/EL4CTEO/rust-blender-mcp/releases/download/v$McpVer/rust-blender-mcp-x86_64-pc-windows-msvc.zip"
$Tools = "D:\GameDev\tools"
$Work = "D:\GameDev\blender-mcp"
$Dl = "$Work\_dl"
New-Item -ItemType Directory -Force $Tools, $Work, $Dl, "$Work\_out" | Out-Null

function Get-Verified($url, $sha, $dest) {
  if (-not (Test-Path $dest)) { curl.exe -sSL -o $dest $url; if ($LASTEXITCODE -ne 0) { throw "download failed: $url" } }
  $got = (Get-FileHash $dest -Algorithm SHA256).Hash.ToLower()
  if ($got -ne $sha) { Remove-Item $dest -Force; throw "sha256 mismatch for $dest (got $got)" }
  Write-Host "verified $dest"
}

# 1. Blender (portable)
$blenderDir = "$Tools\blender-$BlenderVer"
if (-not (Test-Path "$blenderDir\blender.exe")) {
  $zip = "$Dl\blender-$BlenderVer.zip"
  Get-Verified $BlenderUrl $BlenderSha $zip
  $tmp = "$Dl\blender-extract"
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  New-Item -ItemType Directory -Force $tmp | Out-Null
  tar.exe -xf $zip -C $tmp
  if ($LASTEXITCODE -ne 0) { throw "extract failed" }
  $inner = Get-ChildItem $tmp -Directory | Select-Object -First 1
  cmd /c "move `"$($inner.FullName)`" `"$blenderDir`"" | Out-Null
}
if (-not (Test-Path "$blenderDir\blender.exe")) { throw "blender.exe missing after install" }
Write-Host ("BLENDER " + (& "$blenderDir\blender.exe" --version | Select-Object -First 1))

# 2. rust-blender-mcp (server + bridge)
$bin = "$Work\bin"
if (-not (Test-Path "$bin\rust-blender-mcp.exe")) {
  $zip = "$Dl\rust-blender-mcp-$McpVer.zip"
  Get-Verified $McpUrl $McpSha $zip
  $tmp = "$Dl\mcp-extract"
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  New-Item -ItemType Directory -Force $tmp | Out-Null
  tar.exe -xf $zip -C $tmp
  if ($LASTEXITCODE -ne 0) { throw "extract failed" }
  $exe = Get-ChildItem $tmp -Recurse -Filter rust-blender-mcp.exe | Select-Object -First 1
  New-Item -ItemType Directory -Force $bin | Out-Null
  Copy-Item "$($exe.Directory.FullName)\*" $bin -Recurse -Force
}
if (-not (Test-Path "$bin\bmcp_bridge.dll")) { throw "bmcp_bridge.dll is missing next to the exe: the bridge would be downloaded unverified" }

# 3. extension + doctor
& "$bin\rust-blender-mcp.exe" --blender "$blenderDir\blender.exe" install
& "$bin\rust-blender-mcp.exe" --blender "$blenderDir\blender.exe" --exec guarded doctor
Write-Host "SETUP_DONE"
