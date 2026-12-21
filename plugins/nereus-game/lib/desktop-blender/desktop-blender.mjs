#!/usr/bin/env node
// desktop-blender - 맥에서 데스크탑 Blender(rust-blender-mcp)를 한 명령으로 띄우고 연결한다.
//
//   desktop-blender mcp      MCP 서버(stdio). Claude Code·Codex 가 이 명령을 서버로 등록한다.
//   desktop-blender status   데스크탑이 켜져 있는지만 본다(종료 코드 0 켜짐 / 75 꺼짐). Blender 는 띄우지 않는다.
//   desktop-blender config   등록 명령과 config.toml 조각을 출력한다.
//
// MCP 는 시작·도구 목록만으로는 데스크탑에 접속하지 않는다. 첫 도구 호출에서 아래 흐름을 한 번 밟는다(lazy-mcp.mjs).
//
// 흐름: heavy-lock 확인 → ssh -L 로 터널을 열고 같은 세션에서 blender-hold.ps1 이 헤드리스 Blender 를 127.0.0.1 에만 띄운다.
// READY 가 오면 인스턴스 파일에서 토큰을 메모리로만 읽어 `rust-blender-mcp --connect` 에 환경변수로 넘긴다.
// 토큰은 인자·출력·로그·파일 어디에도 남기지 않는다(Blender 를 다시 띄울 때마다 바뀌는 값이다).
// MCP 가 끝나면 터널이 닫히고 Blender 는 마지막 클라이언트가 떠난 2초 뒤 스스로 끝난다 → GPU 가 풀린다.
import { execFile, spawn, spawnSync } from "node:child_process";
import net from "node:net";
import { serveLazy } from "./lazy-mcp.mjs";

export const DEFAULTS = Object.freeze({
  host: "desktop-agent",
  port: 19876,
  exec: "guarded", // 파이썬 실행 정책. off|guarded|full 중 guarded 고정(아래 clampExec 가 강제)
  holdScript: "D:\\GameDev\\tools\\blender-hold.ps1",
  readyTimeoutMs: 150_000,
  lockDir: "D:\\Orca-Desktop-Work\\_out\\heavy-lock", // 데스크탑 무거운 작업의 예약(디렉터리 + owner.txt)
});

const EXIT_OFFLINE = 75; // EX_TEMPFAIL — 데스크탑이 꺼져 있다. 3D 단계를 건너뛰고 태스크로 남긴다
const EXIT_FAILED = 70;
const CATALOG_CONNECT = "127.0.0.1:1"; // 아무도 듣지 않는 포트. 도구 목록만 답하는 로컬 서버용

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
    lockDir: env.DESKTOP_BLENDER_LOCK || DEFAULTS.lockDir,
    lockOwner: env.DESKTOP_BLENDER_LOCK_OWNER || "",
  };
}

function desktopOnline(host) {
  const r = spawnSync("ssh", ["-o", "ConnectTimeout=6", "-o", "BatchMode=yes", host, "echo ok"], { encoding: "utf8", timeout: 15_000 });
  return r.status === 0 && /ok/.test(r.stdout ?? "");
}

/** 이벤트 루프를 막지 않는 ssh 한 번. 기동 중에도 ping·tools/list 에 답해야 한다. */
function sshRun(host, command, timeout) {
  return new Promise((resolve) => {
    execFile("ssh", ["-n", "-o", "ConnectTimeout=6", "-o", "BatchMode=yes", host, command], { encoding: "utf8", timeout }, (error, stdout) =>
      resolve({ ok: !error, stdout: stdout ?? "" }),
    );
  });
}

const psQuote = (value) => `'${String(value).replace(/'/g, "''")}'`;

/** 접속 확인과 heavy-lock 조회를 ssh 한 번에 한다. 잠금은 읽기만 하고 잡거나 풀지 않는다. */
async function checkDesktop(cfg) {
  const lock = psQuote(cfg.lockDir);
  const owner = psQuote(`${cfg.lockDir}\\owner.txt`);
  const r = await sshRun(
    cfg.host,
    `if (Test-Path -LiteralPath ${lock}) { 'LOCKED'; Get-Content -LiteralPath ${owner} -ErrorAction SilentlyContinue } else { 'ok' }`,
    15_000,
  );
  const [first = "", ...rest] = r.stdout.split(/\r?\n/).map((l) => l.trim());
  if (!r.ok || (first !== "ok" && first !== "LOCKED")) {
    throw new Error("데스크탑에 연결할 수 없다(꺼져 있음). 3D 단계를 건너뛰고 태스크로 남긴다.");
  }
  if (first !== "LOCKED") return;
  const holder = rest.filter(Boolean).join(" / ").slice(0, 200);
  if (cfg.lockOwner && holder.includes(cfg.lockOwner)) return;
  throw new Error(`데스크탑 heavy-lock 을 다른 작업이 잡고 있어 Blender 를 띄우지 않는다(소유자: ${holder || "알 수 없음"}). 풀린 뒤 다시 호출한다.`);
}

function portFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
  });
}

async function readToken(cfg, instancePath) {
  const r = await sshRun(cfg.host, `Get-Content -Raw -LiteralPath ${psQuote(instancePath)}`, 20_000);
  if (!r.ok) throw new Error("인스턴스 파일을 읽지 못했다");
  return parseInstance(r.stdout, cfg.port);
}

function waitReady(ssh) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ kind: "fail", code: "READY_TIMEOUT" }), DEFAULTS.readyTimeoutMs);
    const done = (result) => {
      clearTimeout(timer);
      resolve(result);
    };
    let buf = "";
    ssh.stdout.on("data", (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const parsed = parseHoldLine(buf.slice(0, i));
        buf = buf.slice(i + 1);
        if (parsed.kind === "ready" || parsed.kind === "fail") done(parsed);
      }
    });
    ssh.on("error", (e) => done({ kind: "fail", code: `SSH_${e.code ?? "ERROR"}` }));
    ssh.on("exit", (code) => done({ kind: "fail", code: `SSH_EXIT_${code}` }));
  });
}

/** 터널과 헤드리스 Blender 를 띄우고 거기 붙는 MCP 서버를 실행한다. 연 터널은 tunnels 에 남겨 종료 때 모두 닫는다. */
async function startSession(cfg, tunnels) {
  await checkDesktop(cfg);
  if (!(await portFree(cfg.port))) {
    throw new Error(`로컬 포트 ${cfg.port} 가 사용 중이다. 다른 세션이 Blender 를 쓰고 있을 수 있다(GPU 는 한 번에 하나). 끝난 뒤 다시 호출한다.`);
  }
  const ssh = spawn("ssh", buildSshArgs(cfg), { stdio: ["ignore", "pipe", "inherit"] });
  tunnels.add(ssh);
  ssh.on("exit", () => tunnels.delete(ssh));
  try {
    const ready = await waitReady(ssh);
    if (ready.kind !== "ready") {
      const busy = ready.code === "PORT_BUSY" ? " 데스크탑에서 다른 Blender 가 그 포트를 쓰고 있다." : "";
      throw new Error(`Blender 를 띄우지 못했다: ${ready.code}.${busy}`);
    }
    const info = await readToken(cfg, ready.instancePath);
    const { cmd, args, env } = buildMcpCommand({ bin: cfg.bin, port: cfg.port, token: info.token, exec: cfg.exec, env: process.env });
    ssh.stdout.resume(); // 이후 ssh 의 stdout 은 쓰지 않는다
    const child = spawn(cmd, args, { stdio: ["pipe", "pipe", "inherit"], env });
    const killChild = () => child.kill();
    process.once("exit", killChild);
    child.once("exit", () => process.off("exit", killChild));
    const stop = () => {
      child.kill();
      ssh.kill();
    };
    return { child, tunnel: ssh, stop };
  } catch (e) {
    ssh.kill();
    throw e;
  }
}

async function runMcp(cfg) {
  const tunnels = new Set();
  const stopTunnels = () => {
    for (const ssh of tunnels) ssh.kill();
  };
  process.on("exit", stopTunnels);
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => process.exit(130));

  const spawnCatalog = () => {
    const { cmd, args, env } = buildMcpCommand({ bin: cfg.bin, port: cfg.port, token: "catalog", exec: cfg.exec, env: process.env });
    const connectAt = args.indexOf("--connect") + 1;
    const child = spawn(cmd, args.with(connectAt, CATALOG_CONNECT), { stdio: ["pipe", "pipe", "inherit"], env });
    child.on("error", (e) => log(`${cmd} 를 실행하지 못했다: ${e.code ?? "error"}`));
    process.on("exit", () => child.kill());
    return child;
  };

  const launch = () =>
    startSession(cfg, tunnels).catch((e) => {
      log(e.message);
      throw e;
    });
  return serveLazy({ spawnCatalog, startSession: launch });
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
