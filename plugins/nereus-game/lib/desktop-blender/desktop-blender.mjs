#!/usr/bin/env node
// desktop-blender - 맥에서 데스크탑 Blender(rust-blender-mcp)를 한 명령으로 띄우고 연결한다.
//
//   desktop-blender mcp      MCP 서버(stdio). Claude Code·Codex 가 이 명령을 서버로 등록한다.
//   desktop-blender status   데스크탑이 켜져 있는지만 본다(종료 코드 0 켜짐 / 75 꺼짐). Blender 는 띄우지 않는다.
//   desktop-blender config   등록 명령과 config.toml 조각을 출력한다.
//
// 흐름: ssh -L 로 터널을 열고 같은 세션에서 blender-hold.ps1 이 헤드리스 Blender 를 127.0.0.1 에만 띄운다.
// READY 가 오면 인스턴스 파일에서 토큰을 메모리로만 읽어 `rust-blender-mcp --connect` 에 환경변수로 넘긴다.
// 토큰은 인자·출력·로그·파일 어디에도 남기지 않는다(Blender 를 다시 띄울 때마다 바뀌는 값이다).
// MCP 가 끝나면 터널이 닫히고 Blender 는 마지막 클라이언트가 떠난 2초 뒤 스스로 끝난다 → GPU 가 풀린다.
import { spawn, spawnSync } from "node:child_process";

export const DEFAULTS = Object.freeze({
  host: "desktop-agent",
  port: 19876,
  exec: "guarded", // 파이썬 실행 정책. off|guarded|full 중 guarded 고정(아래 clampExec 가 강제)
  holdScript: "D:\\GameDev\\tools\\blender-hold.ps1",
  readyTimeoutMs: 150_000,
});

const EXIT_OFFLINE = 75; // EX_TEMPFAIL — 데스크탑이 꺼져 있다. 3D 단계를 건너뛰고 태스크로 남긴다
const EXIT_FAILED = 70;

const EXEC_POLICIES = ["off", "guarded"];

/** full 은 받지 않는다. 지정이 없거나 모르는 값이면 guarded. */
export function clampExec(value) {
  return EXEC_POLICIES.includes(value) ? value : "guarded";
}

export function parsePort(value, fallback = DEFAULTS.port) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1024 && n <= 65535 ? n : fallback;
}

/** 터널은 맥 loopback ↔ 데스크탑 loopback 만 잇는다. 0.0.0.0 으로 열지 않는다. */
export function buildSshArgs({ host, port, holdScript }) {
  return [
    "-o", "ExitOnForwardFailure=yes",
    "-o", "ServerAliveInterval=15",
    "-o", "ConnectTimeout=10",
    "-L", `127.0.0.1:${port}:127.0.0.1:${port}`,
    host,
    `powershell -NoProfile -ExecutionPolicy Bypass -File ${holdScript} -Port ${port}`,
  ];
}

/** blender-hold.ps1 의 한 줄 출력. READY <pid> <instance-file>. 그 밖의 줄(NO_BLENDER 등)은 오류 코드다. */
export function parseHoldLine(line) {
  const text = String(line).trim();
  const ready = /^READY (\d+) (\S.*)$/.exec(text);
  if (ready) return { kind: "ready", pid: Number(ready[1]), instancePath: ready[2] };
  const fail = /^(NO_BLENDER|NO_BRIDGE|PORT_BUSY|BLENDER_EXITED|BRIDGE_TIMEOUT|BLENDER_TOO_OLD)\b/.exec(text);
  if (fail) return { kind: "fail", code: fail[1], text };
  return { kind: "other" };
}

/** 인스턴스 파일 JSON → 접속 정보. 토큰이 없거나 tcp 주소가 loopback 이 아니면 거부한다. */
export function parseInstance(json, port) {
  let data;
  try {
    data = JSON.parse(String(json).replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("인스턴스 파일이 JSON 이 아니다");
  }
  if (!data || typeof data.token !== "string" || data.token === "") throw new Error("인스턴스 파일에 token 이 없다");
  const tcp = typeof data.tcp === "string" ? data.tcp : "";
  if (tcp !== `127.0.0.1:${port}`) throw new Error(`인스턴스 tcp 주소가 예상(127.0.0.1:${port})과 다르다: ${tcp || "없음"}`);
  return { pid: data.pid, token: data.token, tcp };
}

/** 토큰은 환경변수로만 넘긴다. argv 에 넣으면 ps 에 보인다. */
export function buildMcpCommand({ bin, port, token, exec, env = {} }) {
  return {
    cmd: bin,
    args: ["--exec", clampExec(exec), "--connect", `127.0.0.1:${port}`],
    env: { ...env, BMCP_TOKEN: token },
  };
}

/** 로그에 토큰이 섞여 들어가지 않게 지운다. */
export function redact(text, token) {
  const s = String(text);
  return token ? s.split(token).join("<redacted>") : s;
}

export function configSnippets({ script = "desktop-blender" } = {}) {
  return {
    claude: `claude mcp add --scope user blender -- ${script} mcp`,
    codex: `[mcp_servers.blender]\ncommand = "${script}"\nargs = ["mcp"]\n`,
  };
}

function log(msg) {
  process.stderr.write(`[desktop-blender] ${msg}\n`);
}

function config(env = process.env) {
  return {
    host: env.DESKTOP_BLENDER_HOST || DEFAULTS.host,
    port: parsePort(env.DESKTOP_BLENDER_PORT),
    exec: clampExec(env.BMCP_EXEC),
    holdScript: env.DESKTOP_BLENDER_HOLD || DEFAULTS.holdScript,
    bin: env.RUST_BLENDER_MCP_BIN || "rust-blender-mcp",
  };
}

function desktopOnline(host) {
  const r = spawnSync("ssh", ["-o", "ConnectTimeout=6", "-o", "BatchMode=yes", host, "echo ok"], { encoding: "utf8", timeout: 15_000 });
  return r.status === 0 && /ok/.test(r.stdout ?? "");
}

function readToken(cfg, instancePath) {
  const r = spawnSync("ssh", ["-o", "ConnectTimeout=10", cfg.host, `Get-Content -Raw -LiteralPath '${instancePath.replace(/'/g, "''")}'`], { encoding: "utf8", timeout: 20_000 });
  if (r.status !== 0) throw new Error("인스턴스 파일을 읽지 못했다");
  return parseInstance(r.stdout, cfg.port);
}

async function runMcp(cfg) {
  if (!desktopOnline(cfg.host)) {
    log("데스크탑에 연결할 수 없다(꺼져 있음). 3D 단계를 건너뛰고 태스크로 남긴다.");
    return EXIT_OFFLINE;
  }
  const ssh = spawn("ssh", buildSshArgs(cfg), { stdio: ["ignore", "pipe", "inherit"] });
  const stop = () => { if (!ssh.killed) ssh.kill(); };
  process.on("exit", stop);
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => { stop(); process.exit(130); });

  const ready = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ kind: "fail", code: "READY_TIMEOUT" }), DEFAULTS.readyTimeoutMs);
    let buf = "";
    ssh.stdout.on("data", (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const parsed = parseHoldLine(buf.slice(0, i));
        buf = buf.slice(i + 1);
        if (parsed.kind === "ready" || parsed.kind === "fail") { clearTimeout(timer); resolve(parsed); return; }
      }
    });
    ssh.on("exit", (code) => { clearTimeout(timer); resolve({ kind: "fail", code: `SSH_EXIT_${code}` }); });
  });
  if (ready.kind !== "ready") {
    log(`Blender 를 띄우지 못했다: ${ready.code}`);
    stop();
    return EXIT_FAILED;
  }
  let info;
  try {
    info = readToken(cfg, ready.instancePath);
  } catch (e) {
    log(redact(e.message, ""));
    stop();
    return EXIT_FAILED;
  }
  const { cmd, args, env } = buildMcpCommand({ bin: cfg.bin, port: cfg.port, token: info.token, exec: cfg.exec, env: process.env });
  // 이후 ssh 의 stdout 은 쓰지 않는다. MCP stdio 는 이 프로세스의 stdin/stdout 을 그대로 물려준다.
  ssh.stdout.resume();
  const mcp = spawn(cmd, args, { stdio: "inherit", env });
  return await new Promise((resolve) => {
    mcp.on("error", (e) => { log(`${cmd} 를 실행하지 못했다: ${e.code ?? "error"}`); resolve(EXIT_FAILED); });
    mcp.on("exit", (code) => resolve(code ?? 0));
  }).finally(stop);
}

async function main(argv, env) {
  const cfg = config(env);
  const sub = argv[0] ?? "mcp";
  if (sub === "status") {
    const up = desktopOnline(cfg.host);
    process.stdout.write(up ? "online\n" : "offline\n");
    return up ? 0 : EXIT_OFFLINE;
  }
  if (sub === "config") {
    const c = configSnippets();
    process.stdout.write(`# Claude Code\n${c.claude}\n\n# ~/.codex/config.toml\n${c.codex}`);
    return 0;
  }
  if (sub === "mcp") return runMcp(cfg);
  process.stderr.write("usage: desktop-blender [mcp|status|config]\n");
  return 64;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main(process.argv.slice(2), process.env).then((code) => process.exit(code));
}
