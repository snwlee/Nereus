#!/usr/bin/env bash
# desktop-blender-setup.sh - run from the Mac once the desktop is on.
#   deploy    copy the desktop scripts to D:\GameDev\tools and run setup-desktop.ps1 (Blender + rust-blender-mcp + extension + doctor)
#   example   run the sample crate asset on the desktop, pull crate.glb / crate.png / report.json to ./blender-example/
#   all       deploy, then example
# One GPU user at a time: refuses to start while a Blender or an emulator is already running there.
set -euo pipefail
HOST=desktop-agent
HERE="$(cd "$(dirname "$0")" && pwd)"
TOOLS_WIN='D:\GameDev\tools'; TOOLS_SCP='D:/GameDev/tools'
WORK_WIN='D:\GameDev\blender-mcp'; WORK_SCP='D:/GameDev/blender-mcp'

online() { ssh -o ConnectTimeout=6 -o BatchMode=yes "$HOST" 'echo ok' 2>/dev/null | grep -q ok; }
online || { echo "desktop is off (nothing started)"; exit 75; }

deploy() {
  scp -q "$HERE"/desktop/*.ps1 "$HERE"/desktop/example_crate.py "$HOST:$TOOLS_SCP/"
  ssh "$HOST" "powershell -NoProfile -ExecutionPolicy Bypass -File $TOOLS_WIN\\setup-desktop.ps1"
}

example() {
  local busy
  busy=$(ssh "$HOST" 'Get-Process blender,emulator,qemu-system-x86_64 -ErrorAction SilentlyContinue | Measure-Object | % Count' | tr -d '\r' || true)
  [ "${busy:-0}" = "0" ] || { echo "GPU busy (blender/emulator running); try later"; exit 76; }
  ssh "$HOST" 'if (Test-Path D:\GameDev\imagegen\ig.cmd) { cmd /c "D:\GameDev\imagegen\ig.cmd unload" }' >/dev/null || true
  local blender out="$WORK_WIN\\_out\\example"
  blender=$(ssh "$HOST" "(Get-ChildItem D:\\GameDev\\tools\\blender-*\\blender.exe | Sort-Object FullName -Descending | Select-Object -First 1).FullName" | tr -d '\r' || true)
  ssh "$HOST" "& '$blender' --background --factory-startup --python $TOOLS_WIN\\example_crate.py -- $out" | grep -E '^REPORT|Error|Traceback' || true
  mkdir -p blender-example
  for f in crate.glb crate.png report.json; do scp -q "$HOST:$WORK_SCP/_out/example/$f" blender-example/; done
  cat blender-example/report.json; echo
}

case "${1:-}" in
  deploy) deploy ;;
  example) example ;;
  all) deploy; example ;;
  *) echo "usage: $0 deploy|example|all"; exit 64 ;;
esac
