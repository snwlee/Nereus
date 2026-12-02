// 연결된 rea 의 실제 도구 목록을 덤프한다 — 분류표(lib/rea-7.json) 갱신의 입력.
//   node plugins/nereus-rea/scripts/probe-tools.mjs > tools-<버전>.json            # PATH 의 `rea`
//   node plugins/nereus-rea/scripts/probe-tools.mjs --entry /abs/node_modules/rea-agents/scripts/rea.mjs
// 그 다음: node plugins/nereus-rea/scripts/build-tool-table.mjs tools-<버전>.json > plugins/nereus-rea/lib/rea-7.json
//
// rea 는 Node ^22.23.4 || ^24.22.1 || >=26.12.1 이 필요하다. 대상 파일은 읽지 않는다 — initialize 와 tools/list 만 보낸다.
// Linux 서버라면 컨테이너 안에서 `--network none` 으로 돌린다(safety.md).
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const at = args.indexOf("--entry");
const entry = at >= 0 ? args[at + 1] : null;
const child = entry
  ? spawn(process.execPath, [entry, "mcp"], { stdio: ["pipe", "pipe", "inherit"] })
  : spawn("rea", ["mcp"], { stdio: ["pipe", "pipe", "inherit"], shell: process.platform === "win32" });

const send = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
const finish = (code, msg) => {
  if (msg) process.stderr.write(`${msg}\n`);
  child.kill();
  process.exit(code);
};
const timer = setTimeout(() => finish(1, "60초 안에 tools/list 응답이 없다 — `rea doctor` 와 Node 버전을 확인한다"), 60_000);

let server = { name: "rea", version: "unknown" };
let buf = "";
child.on("error", (e) => finish(1, `rea 를 띄우지 못했다: ${e.message}`));
child.stdout.on("data", (d) => {
  buf += d;
  for (let i = buf.indexOf("\n"); i >= 0; i = buf.indexOf("\n")) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { continue; }
    if (msg.id === 1) {
      server = msg.result?.serverInfo ?? server;
      send({ jsonrpc: "2.0", method: "notifications/initialized" });
      send({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
    } else if (msg.id === 2) {
      clearTimeout(timer);
      const tools = (msg.result?.tools ?? []).map((t) => ({ name: t.name, keys: Object.keys(t.inputSchema?.properties ?? {}).sort() }));
      process.stdout.write(`${JSON.stringify({ source: "rea mcp tools/list", observedAt: new Date().toISOString().slice(0, 10), server, tools }, null, 1)}\n`);
      finish(0);
    }
  }
});
send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "nereus-rea-probe", version: "0.1.0" } } });
