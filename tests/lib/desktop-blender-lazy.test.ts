// 지연 기동 통합 테스트. 실제 래퍼를 띄우되 ssh 와 rust-blender-mcp 는 PATH·환경변수로 가짜를 끼운다(원격 접속 없음).
import { afterEach, describe, expect, it, vi } from "vitest";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { idlePolicy } from "../../plugins/nereus-game/lib/desktop-blender/idle.mjs";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

vi.setConfig({ testTimeout: 60_000 }); // 프로세스를 여러 개 띄우는 테스트라 부하가 높으면 느려진다

// 맥에서 데스크탑을 부리는 래퍼다. 가짜 ssh 가 shebang 스크립트라 Windows 에서는 실행되지 않고 진짜 ssh.exe 로 떨어진다.
const posixOnly = describe.skipIf(process.platform === "win32");

const SCRIPT = path.resolve("plugins/nereus-game/lib/desktop-blender/desktop-blender.mjs");

const FAKE_SSH = `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const cmd = process.argv[process.argv.length - 1];
const mode = process.env.FAKE_MODE || "online";
const lock = process.env.FAKE_LOCK;
const owner = (/\\$o='([^']*)'/.exec(cmd) || [])[1];
const kind = cmd.includes("blender-hold") ? "launch" : cmd.includes("Get-Content -Raw") ? "token"
  : cmd.includes("Directory]::Move") ? "acquire" : cmd.includes("NOTMINE") ? "release" : cmd.includes("'ALIVE'") ? "gone" : "other";
fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ kind, pid: process.pid }) + "\\n");
if (mode === "offline" || fs.existsSync(lock + ".netdown")) process.exit(255);
const holder = () => { try { return fs.readFileSync(path.join(lock, "owner.txt"), "utf8"); } catch { return ""; } };
if (kind === "acquire") {
  const tmp = lock + ".tmp-" + process.pid;
  fs.mkdirSync(tmp);
  fs.writeFileSync(path.join(tmp, "owner.txt"), owner + "\\nstart 2026-12-22T08:37:16\\n");
  try { if (fs.existsSync(lock) && !fs.readdirSync(lock).length) throw 0; fs.renameSync(tmp, lock); process.stdout.write("ACQUIRED\\n"); }
  catch { fs.rmSync(tmp, { recursive: true }); process.stdout.write("LOCKED\\n" + holder()); if (!holder()) process.exitCode = 1; }
}
if (kind === "release") {
  if (!fs.existsSync(lock)) process.stdout.write("NONE\\n");
  else if (holder().split("\\n")[0] !== owner) process.stdout.write("NOTMINE\\n");
  else if (fs.existsSync(lock + ".busy") || (!/\\$p=0;/.test(cmd) && fs.existsSync(lock + ".alive"))) process.stdout.write("BUSY\\n");
  // PID 를 모를 때: 잠금 뒤에 뜬 Blender 가 있으면 BUSY (스크립트가 그 검사를 담고 있을 때만)
  else if (cmd.includes("StartTime") && fs.existsSync(lock + ".blender")) process.stdout.write("BUSY\\n");
  else { fs.rmSync(lock, { recursive: true }); process.stdout.write("RELEASED\\n"); }
}
if (kind === "gone") {
  const until = Date.now() + Number((/\\$n=(\\d+)/.exec(cmd) || [])[1] || 0) * 500;
  const poll = () => !fs.existsSync(lock + ".alive") ? process.stdout.write("GONE\\n") : Date.now() > until ? process.stdout.write("ALIVE\\n") : setTimeout(poll, 20);
  poll();
}
const tokenDelay = mode === "shorttunnel" ? 300 : 0;
if (kind === "token") setTimeout(() => process.stdout.write(JSON.stringify({ pid: 1, token: "T0KEN", tcp: "127.0.0.1:" + process.env.DESKTOP_BLENDER_PORT })), tokenDelay);
if (kind === "launch" && mode === "dropped") process.exit(255);
if (kind === "launch" && mode === "latestart") {
  const code = "const fs=require('fs');const f=process.argv[1];setTimeout(()=>{fs.writeFileSync(f,'');setTimeout(()=>fs.rmSync(f,{force:true}),1500)},500)";
  require("node:child_process").spawn(process.execPath, ["-e", code, lock + ".blender"], { detached: true, stdio: "ignore" }).unref();
  setInterval(() => {}, 1000);
} else if (kind === "launch") {
  setTimeout(() => process.stdout.write(mode === "portbusy" ? "PORT_BUSY 1\\n" : "READY 1 C:\\\\i\\\\1.json\\n"), Number(process.env.FAKE_DELAY || 0));
  if (mode !== "shorttunnel") setInterval(() => {}, 1000);
}
`;

const FAKE_MCP = `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const connect = process.argv[process.argv.indexOf("--connect") + 1];
const real = process.env.BMCP_TOKEN === "T0KEN";
const note = (entry) => fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ pid: process.pid, ...entry }) + "\\n");
note({ kind: real ? "mcp" : "catalog" });
const flag = (name) => fs.existsSync(path.join(path.dirname(process.env.FAKE_LOG), name));
let buf = "", initialized = false;
process.stdin.on("data", (c) => {
  buf += c;
  let i;
  while ((i = buf.indexOf("\\n")) >= 0) {
    const m = JSON.parse(buf.slice(0, i));
    buf = buf.slice(i + 1);
    if (m.method === "notifications/initialized") initialized = true;
    if (m.id === undefined) continue;
    let result = m.method === "tools/list" ? { tools: [{ name: "scene" }] } : {};
    let delay = 0;
    if (m.method === "tools/call") {
      const { name, arguments: args = {} } = m.params;
      note({ kind: "tool:" + name, args });
      result = { content: [{ type: "text", text: [real, initialized, connect].join(" ") }] };
      delay = args.delay || 0;
      if (name === "render") {
        result = { content: [{ type: "text", text: "jobs" }], structuredContent: { jobs: flag("render-running") ? [{ state: "running" }] : [{ state: "succeeded" }] }, isError: flag("status-fail") };
      }
      if (name === "file") {
        result = { content: [{ type: "text", text: "disk full" }], isError: flag("save-fail") };
        delay = flag("save-slow") ? 600 : 0;
      }
    }
    setTimeout(() => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, result }) + "\\n"), delay);
  }
});
process.stdin.on("end", () => process.exit(0));
`;

type Msg = { id?: number | string; result?: any; error?: any };

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const c of cleanups.splice(0)) c();
});

const freePort = () =>
  new Promise<number>((resolve) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as net.AddressInfo;
      s.close(() => resolve(port));
    });
  });

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

async function until(fn: () => boolean, ms = 20_000) {
  const end = Date.now() + ms;
  while (!fn()) {
    if (Date.now() > end) throw new Error("timeout");
    await new Promise((r) => setTimeout(r, 25));
  }
}

async function start(env: Record<string, string> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lazy-blender-"));
  fs.writeFileSync(path.join(dir, "ssh"), FAKE_SSH, { mode: 0o755 });
  fs.writeFileSync(path.join(dir, "bmcp"), FAKE_MCP, { mode: 0o755 });
  const logFile = path.join(dir, "log");
  const lockDir = env.FAKE_LOCK ?? path.join(dir, "heavy-lock");
  fs.writeFileSync(logFile, "");
  const port = env.DESKTOP_BLENDER_PORT ?? String(await freePort());
  const child: ChildProcess = spawn(process.execPath, [SCRIPT, "mcp"], {
    stdio: ["pipe", "pipe", "pipe"],
    env: {
      ...process.env,
      PATH: `${dir}${path.delimiter}${process.env.PATH}`,
      RUST_BLENDER_MCP_BIN: path.join(dir, "bmcp"),
      FAKE_LOG: logFile,
      // 가짜 ssh 가 지워진 뒤에 남은 감시 프로세스가 실제 데스크탑에 닿지 않게 한다
      DESKTOP_BLENDER_HOST: "bmcp-test.invalid",
      DESKTOP_BLENDER_LOCK: "T:\\fake\\heavy-lock",
      FAKE_LOCK: lockDir,
      DESKTOP_BLENDER_REAP_RETRY_MS: "50",
      DESKTOP_BLENDER_REAP_SETTLE_MS: "300",
      DESKTOP_BLENDER_LATE_START_MS: "200",
      DESKTOP_BLENDER_GONE_MS: "1000",
      DESKTOP_BLENDER_PORT: port,
      ...env,
    },
  });
  const messages: Msg[] = [];
  let buf = "";
  child.stdout!.setEncoding("utf8").on("data", (c: string) => {
    buf += c;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      messages.push(JSON.parse(buf.slice(0, i)));
      buf = buf.slice(i + 1);
    }
  });
  let stderr = "";
  child.stderr!.setEncoding("utf8").on("data", (c: string) => (stderr += c));
  const exited = new Promise<number | null>((r) => child.on("exit", r));
  const log = () =>
    fs.readFileSync(logFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { kind: string; pid: number; args?: any });
  cleanups.push(() => {
    child.kill("SIGKILL");
    for (const e of log()) if (alive(e.pid)) process.kill(e.pid, "SIGKILL");
    fs.rmSync(dir, { recursive: true, force: true });
  });
  let nextId = 1;
  const send = (m: object) => child.stdin!.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
  const request = async (method: string, params: object = {}) => {
    const id = nextId++;
    send({ id, method, params });
    await until(() => messages.some((m) => m.id === id));
    return messages.find((m) => m.id === id)!;
  };
  const handshake = async () => {
    await request("initialize", { protocolVersion: "2025-06-18", capabilities: {} });
    send({ method: "notifications/initialized" });
  };
  const count = (kind: string) => log().filter((e) => e.kind === kind).length;
  const sshCalls = () => log().filter((e) => ["acquire", "release", "launch", "token", "other"].includes(e.kind));
  const call = () => request("tools/call", { name: "scene", arguments: {} });
  const tool = (name: string, args: object = {}) => request("tools/call", { name, arguments: args });
  const owner = () => fs.readFileSync(path.join(lockDir, "owner.txt"), "utf8");
  const set = (name: string, on = true) => (on ? fs.writeFileSync(path.join(dir, name), "") : fs.rmSync(path.join(dir, name)));
  const launched = () => log().filter((e) => e.kind === "launch");
  const lockFlag = (name: string, on: boolean) => (on ? fs.writeFileSync(`${lockDir}.${name}`, "") : fs.rmSync(`${lockDir}.${name}`));
  return { child, exited, messages, send, request, handshake, call, tool, count, sshCalls, log, port, lockDir, owner, set, lockFlag, launched, stderr: () => stderr };
}

const text = (m: Msg) => m.result.content[0].text as string;

posixOnly("desktop-blender mcp 지연 기동", () => {
  it("initialize 와 tools/list 만으로는 ssh 를 실행하지 않는다", async () => {
    const s = await start();
    await s.handshake();
    const list = await s.request("tools/list");
    expect(list.result.tools.map((t: { name: string }) => t.name)).toEqual(["scene", "desktop_lock", "desktop_release"]);
    expect(s.sshCalls()).toEqual([]);
  });

  it("첫 도구 호출에서 한 번 띄우고 초기화를 재현한 서버가 답한다", async () => {
    const s = await start();
    await s.handshake();
    expect(text(await s.call())).toBe(`true true 127.0.0.1:${s.port}`);
    await s.call();
    expect(s.count("launch")).toBe(1);
    expect(s.messages.filter((m) => typeof m.id === "string")).toEqual([]);
  });

  it("동시에 온 첫 호출들은 한 번의 기동을 공유한다", async () => {
    const s = await start({ FAKE_DELAY: "400" });
    await s.handshake();
    const replies = await Promise.all([s.call(), s.call(), s.call()]);
    expect(replies.map((r) => text(r).startsWith("true"))).toEqual([true, true, true]);
    expect(s.count("launch")).toBe(1);
    expect(s.count("mcp")).toBe(1);
  });

  it("꺼진 데스크탑이면 바로 안내하고 서버는 살아 있으며 다음 호출에서 다시 시도한다", async () => {
    const s = await start({ FAKE_MODE: "offline" });
    await s.handshake();
    const r = await s.call();
    expect(r.result.isError).toBe(true);
    expect(text(r)).toContain("꺼져 있음");
    expect((await s.request("tools/list")).result.tools).toHaveLength(3);
    await s.call();
    expect(s.count("acquire")).toBe(2);
    expect(s.count("launch")).toBe(0);
  });

  it("다른 세션이 로컬 포트를 쓰고 있으면 원격 기동 없이 알려 준다", async () => {
    const server = net.createServer();
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    cleanups.push(() => server.close());
    const s = await start({ DESKTOP_BLENDER_PORT: String((server.address() as net.AddressInfo).port) });
    await s.handshake();
    expect(text(await s.call())).toContain("다른 세션");
    expect(s.count("launch")).toBe(0);
  });

  it("원격 기동 실패는 오류로 돌려주고 터널을 닫는다", async () => {
    const s = await start({ FAKE_MODE: "portbusy" });
    await s.handshake();
    expect(text(await s.call())).toContain("PORT_BUSY");
    const launch = s.log().find((e) => e.kind === "launch")!;
    await until(() => !alive(launch.pid));
  });

  it("터널이 끊기면 다음 호출에서 다시 띄운다", async () => {
    const s = await start();
    await s.handshake();
    await s.call();
    process.kill(s.log().find((e) => e.kind === "launch")!.pid, "SIGKILL");
    await until(() => !alive(s.log().find((e) => e.kind === "mcp")!.pid));
    expect(text(await s.call()).startsWith("true")).toBe(true);
    expect(s.count("launch")).toBe(2);
  });

  it("토큰을 읽는 사이에 터널이 끊기면 죽은 세션을 쓰지 않는다", async () => {
    const s = await start({ FAKE_MODE: "shorttunnel" });
    await s.handshake();
    const r = await s.call();
    expect(r.result.isError).toBe(true);
    expect(text(r)).toContain("터널");
  });

  for (const [name, end] of [
    ["stdin 종료", (c: ChildProcess) => c.stdin!.end()],
    ["SIGTERM", (c: ChildProcess) => c.kill("SIGTERM")],
  ] as const) {
    it(`세션 종료(${name}) 시 터널과 하위 프로세스를 정리한다`, async () => {
      const s = await start();
      await s.handshake();
      await s.call();
      end(s.child);
      await s.exited;
      await until(() => s.log().every((e) => !alive(e.pid)));
    });
  }

  it("기동 중에 세션이 끝나도 터널을 남기지 않는다", async () => {
    const s = await start({ FAKE_DELAY: "60000" });
    await s.handshake();
    s.send({ id: 99, method: "tools/call", params: { name: "scene" } });
    await until(() => s.count("launch") === 1);
    s.child.stdin!.end();
    expect(await s.exited).toBe(0);
    await until(() => s.log().every((e) => !alive(e.pid)));
  });
});

const FOREIGN = "fd3d worker task_0409de1c7da3 analyze+test";

function foreignLock(line = FOREIGN) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "lazy-lock-"));
  const dir = path.join(root, "heavy-lock");
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, "owner.txt"), `${line}\nstart 2026-12-22T08:37:16\n`);
  cleanups.push(() => fs.rmSync(root, { recursive: true, force: true }));
  return dir;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function running(env: Record<string, string> = {}) {
  const s = await start(env);
  await s.handshake();
  expect((await s.call()).result.isError).toBeUndefined();
  return s;
}

posixOnly("heavy-lock", () => {
  it("잠금이 없으면 규약 형식으로 잡고 띄운다", async () => {
    const s = await running();
    expect(s.owner()).toMatch(/^blender-mcp \S+ desktop-blender\nstart \d{4}-\d\d-\d\dT/);
    expect(s.log().findIndex((e) => e.kind === "acquire")).toBeLessThan(s.log().findIndex((e) => e.kind === "launch"));
  });

  for (const [name, end] of [
    ["stdin 종료", (c: ChildProcess) => c.stdin!.end()],
    ["SIGTERM", (c: ChildProcess) => c.kill("SIGTERM")],
    ["강제 종료(SIGKILL)", (c: ChildProcess) => c.kill("SIGKILL")],
  ] as const) {
    it(`${name} 뒤에 자기 잠금을 지운다`, async () => {
      const s = await running();
      end(s.child);
      await until(() => !fs.existsSync(s.lockDir));
      const launch = s.log().find((e) => e.kind === "launch")!;
      await until(() => !alive(launch.pid));
    });
  }

  it("기동 중에 강제 종료돼도 남은 터널을 끊고 잠금을 지운다", async () => {
    const s = await start({ FAKE_DELAY: "60000" });
    await s.handshake();
    s.send({ id: 99, method: "tools/call", params: { name: "scene" } });
    await until(() => s.count("launch") === 1);
    s.child.kill("SIGKILL");
    const launch = s.log().find((e) => e.kind === "launch")!;
    await until(() => !alive(launch.pid) && !fs.existsSync(s.lockDir));
  });

  it("기동 실패면 잠금을 지운다", async () => {
    const s = await start({ FAKE_MODE: "portbusy" });
    await s.handshake();
    await s.call();
    await until(() => !fs.existsSync(s.lockDir));
  });

  it("터널이 끊기면 잠금을 지우고 다음 호출에서 다시 잡는다", async () => {
    const s = await running();
    process.kill(s.log().find((e) => e.kind === "launch")!.pid, "SIGKILL");
    await until(() => !fs.existsSync(s.lockDir));
    expect((await s.call()).result.isError).toBeUndefined();
    expect(fs.existsSync(s.lockDir)).toBe(true);
  });

  it("Blender 가 아직 살아 있거나 데스크탑에 닿지 않으면 지우지 않고 다시 시도한다", async () => {
    const s = await running();
    fs.writeFileSync(`${s.lockDir}.netdown`, "");
    s.child.kill("SIGKILL");
    await sleep(300);
    expect(fs.existsSync(s.lockDir)).toBe(true);
    fs.writeFileSync(`${s.lockDir}.busy`, "");
    fs.rmSync(`${s.lockDir}.netdown`);
    await sleep(300);
    expect(fs.existsSync(s.lockDir)).toBe(true);
    fs.rmSync(`${s.lockDir}.busy`);
    await until(() => !fs.existsSync(s.lockDir));
  });

  it("그 사이 주인이 바뀐 잠금은 지우지 않는다", async () => {
    const s = await running();
    fs.writeFileSync(path.join(s.lockDir, "owner.txt"), `${FOREIGN}\n`);
    s.child.stdin!.end();
    await until(() => s.count("release") >= 1);
    await sleep(200);
    expect(s.owner()).toContain(FOREIGN);
  });

  it("남의 잠금이면 띄우지 않고 주인을 알려 주되 task ID 는 베낄 수 없게 줄인다", async () => {
    const s = await start({ FAKE_LOCK: foreignLock() });
    await s.handshake();
    const r = await s.call();
    expect(r.result.isError).toBe(true);
    expect(text(r)).toContain("fd3d worker task_0409…");
    expect(text(r)).not.toContain("task_0409de1c7da3");
    expect(text(r)).toContain("desktop_lock");
    expect(s.count("launch")).toBe(0);
    s.child.stdin!.end();
    await s.exited;
    await sleep(500);
    expect(s.owner()).toContain(FOREIGN);
  });

  it("owner.txt 가 없는 잠금도 남의 것으로 보고 건드리지 않는다", async () => {
    const dir = foreignLock();
    fs.rmSync(path.join(dir, "owner.txt"));
    const s = await start({ FAKE_LOCK: dir });
    await s.handshake();
    expect(text(await s.call())).toContain("알 수 없음");
    expect(s.count("launch")).toBe(0);
    s.child.stdin!.end();
    await s.exited;
    expect(fs.existsSync(dir)).toBe(true);
  });

  it("세션 도중 자기 task ID 를 선언하면 그 잠금을 빌려 쓰고 끝나도 남긴다", async () => {
    const s = await start({ FAKE_LOCK: foreignLock() });
    await s.handshake();
    expect((await s.call()).result.isError).toBe(true);
    expect((await s.tool("desktop_lock", { task_id: "task_0409de1c7da3" })).result.isError).toBeUndefined();
    expect((await s.call()).result.isError).toBeUndefined();
    expect(s.count("launch")).toBe(1);
    s.child.stdin!.end();
    await s.exited;
    await sleep(500);
    expect(s.owner()).toContain(FOREIGN);
  });

  it("다른 task ID·부분 문자열·형식이 아닌 값으로는 통과하지 못한다", async () => {
    const s = await start({ FAKE_LOCK: foreignLock(), DESKTOP_BLENDER_LOCK_OWNER: "worker" });
    await s.handshake();
    for (const task_id of ["worker", "task_", "task_0409", "task_ffffffffffff"]) {
      await s.tool("desktop_lock", { task_id });
      expect((await s.call()).result.isError).toBe(true);
    }
    expect(s.count("launch")).toBe(0);
  });

  it("두 세션이 동시에 잡으려 하면 하나만 띄운다", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "lazy-race-"));
    cleanups.push(() => fs.rmSync(root, { recursive: true, force: true }));
    const FAKE_LOCK = path.join(root, "heavy-lock");
    const a = await start({ FAKE_LOCK });
    const b = await start({ FAKE_LOCK });
    await Promise.all([a.handshake(), b.handshake()]);
    const replies = await Promise.all([a.call(), b.call()]);
    expect(replies.filter((r) => r.result.isError).length).toBe(1);
    expect(a.count("launch") + b.count("launch")).toBe(1);
    expect(fs.existsSync(FAKE_LOCK)).toBe(true);
    a.child.stdin!.end();
    b.child.stdin!.end();
    await until(() => !fs.existsSync(FAKE_LOCK));
  });

  it("desktop_release 는 Blender 를 내리고 자기 잠금을 지운 뒤 답한다", async () => {
    const s = await running();
    const r = await s.tool("desktop_release");
    expect(text(r)).toContain("내렸다");
    expect(fs.existsSync(s.lockDir)).toBe(false);
    await until(() => !alive(s.log().find((e) => e.kind === "launch")!.pid));
    expect((await s.call()).result.isError).toBeUndefined();
    expect(s.count("launch")).toBe(2);
  });
});

const IDLE = { DESKTOP_BLENDER_IDLE_MINUTES: "0.005" }; // 300ms
const up = (s: Awaited<ReturnType<typeof start>>) => s.launched().some((e) => alive(e.pid));

posixOnly("유휴 자동 반납", () => {

  it("유휴 시간이 지나면 상태를 확인하고 복구 사본을 저장한 뒤 내리고 자기 잠금을 푼다", async () => {
    const s = await running(IDLE);
    await until(() => !up(s) && !fs.existsSync(s.lockDir));
    const tools = s.log().filter((e) => e.kind.startsWith("tool:"));
    expect(tools.map((e) => e.kind)).toEqual(["tool:scene", "tool:render", "tool:file"]);
    expect(tools[1].args).toEqual({ action: "status" });
    expect(tools[2].args).toMatchObject({ action: "save_copy", atomic: true, verify: true });
    expect(tools[2].args.path).toMatch(/^D:\\GameDev\\blender-mcp\\_out\\recovery\\idle-\d{8}-\d{6}-[0-9a-f]{8}\.blend$/);
    expect(s.messages.filter((m) => typeof m.id === "string")).toEqual([]);
  });

  it("다음 호출은 다시 잠금을 잡고 띄우며 한 번만 복구 사본 경로를 알려 준다", async () => {
    const s = await running({ DESKTOP_BLENDER_IDLE_MINUTES: "0.02" }); // 1.2초
    await until(() => !up(s) && !fs.existsSync(s.lockDir));
    const saved = s.log().find((e) => e.kind === "tool:file")!.args.path as string;
    const r = await s.call();
    expect(r.result.isError).toBeUndefined();
    expect(r.result.content[1].text).toContain(saved);
    expect(r.result.content[1].text).toContain("유휴");
    expect(fs.existsSync(s.lockDir)).toBe(true);
    expect(s.count("launch")).toBe(2);
    expect((await s.call()).result.content).toHaveLength(1);
  });

  it("빌린 잠금은 남기고 Blender 만 내린다", async () => {
    const s = await start({ ...IDLE, FAKE_LOCK: foreignLock() });
    await s.handshake();
    await s.tool("desktop_lock", { task_id: "task_0409de1c7da3" });
    await s.call();
    await until(() => !up(s));
    expect(s.owner()).toContain(FOREIGN);
  });

  it("처리 중인 호출이 있으면 유휴로 보지 않는다", async () => {
    const s = await running(IDLE);
    const r = await s.tool("scene", { delay: 1200 });
    expect(r.result.isError).toBeUndefined();
    expect(s.count("tool:file")).toBe(0);
  });

  for (const [name, flag, reason] of [
    ["렌더 작업이 돌고 있으면", "render-running", "렌더 작업이 돌고 있다"],
    ["작업 상태 확인에 실패하면", "status-fail", "상태를 확인하지 못했다"],
    ["복구 사본 저장에 실패하면", "save-fail", "disk full"],
  ] as const) {
    it(`${name} 내리지 않고 이유를 남긴 뒤 다음 주기에 다시 시도한다`, async () => {
      const s = await start(IDLE);
      await s.handshake();
      s.set(flag);
      await s.call();
      await until(() => s.count("tool:render") >= 2);
      expect(up(s)).toBe(true);
      expect(fs.existsSync(s.lockDir)).toBe(true);
      expect(s.stderr()).toContain(reason);
      s.set(flag, false);
      await until(() => !up(s) && !fs.existsSync(s.lockDir));
    });
  }

  it("저장하는 동안 새 호출이 오면 내리지 않는다", async () => {
    const s = await start({ DESKTOP_BLENDER_IDLE_MINUTES: "0.02" });
    await s.handshake();
    s.set("save-slow");
    await s.call();
    await until(() => s.count("tool:file") === 1);
    const r = await s.call();
    expect(r.result.content).toHaveLength(1);
    await sleep(700); // 먼저 시작한 저장이 끝난 뒤
    expect(up(s)).toBe(true);
    expect(s.count("launch")).toBe(1);
  });

  it("기동 중에 호출이 취소돼도 띄운 Blender 는 유휴 뒤에 내린다", async () => {
    const s = await start({ ...IDLE, FAKE_DELAY: "600" });
    await s.handshake();
    s.send({ id: 99, method: "tools/call", params: { name: "scene" } });
    await until(() => s.count("launch") === 1);
    s.send({ method: "notifications/cancelled", params: { requestId: 99 } });
    await until(() => !up(s) && !fs.existsSync(s.lockDir));
    expect(s.count("tool:scene")).toBe(0);
  });

  it("내린 직후에 온 호출도 다시 띄워 답한다", async () => {
    const s = await running(IDLE);
    await until(() => s.count("tool:file") === 1);
    await sleep(20);
    expect((await s.call()).result.isError).toBeUndefined();
    expect(up(s)).toBe(true);
  });
});

posixOnly("테스트 ssh 차단", () => {
  it("가짜가 없어도 PATH 의 ssh 는 저장소의 차단용 스텁이다", () => {
    const r = spawnSync("ssh", ["desktop-agent", "echo ok"], { encoding: "utf8" });
    expect(r.status).toBe(255);
    expect(r.stderr).toContain("blocked in tests");
  });
});

posixOnly("READY 전에 끊긴 기동 (실측 결함 A)", () => {
  it("강제 종료 뒤에 Blender 가 뒤늦게 떠도 그것이 끝날 때까지 잠금을 지우지 않는다", async () => {
    const s = await start({ FAKE_MODE: "latestart", DESKTOP_BLENDER_LATE_START_MS: "1000" });
    await s.handshake();
    s.send({ id: 99, method: "tools/call", params: { name: "scene" } });
    await until(() => s.count("launch") === 1);
    s.child.kill("SIGKILL");
    const blender = () => fs.existsSync(`${s.lockDir}.blender`);
    let seen = false;
    let unlocked = false; // 잠금 없이 Blender 가 떠 있던 순간
    await until(() => {
      seen ||= blender();
      unlocked ||= blender() && !fs.existsSync(s.lockDir);
      return seen && !blender() && !fs.existsSync(s.lockDir);
    });
    expect(unlocked).toBe(false);
  });

  it("원격 스크립트가 실패를 알린 기동은 기다리지 않고 지운다", async () => {
    const s = await start({ FAKE_MODE: "portbusy", DESKTOP_BLENDER_LATE_START_MS: "60000" });
    await s.handshake();
    await s.call();
    await until(() => !fs.existsSync(s.lockDir), 5000);
  });
});

posixOnly("desktop_release 는 원격 종료를 확인한다 (실측 결함 B)", () => {
  async function borrowed(env: Record<string, string> = {}) {
    const s = await start({ FAKE_LOCK: foreignLock(), ...env });
    await s.handshake();
    await s.tool("desktop_lock", { task_id: "task_0409de1c7da3" });
    await s.call();
    return s;
  }

  for (const [name, make] of [["빌린 잠금", () => borrowed()], ["자기 잠금", () => running()]] as const) {
    it(`${name}: Blender 가 사라진 뒤에 내렸다고 답한다`, async () => {
      const s = await make();
      s.lockFlag("alive", true);
      let answered = false;
      const reply = s.tool("desktop_release").then((r) => ((answered = true), r));
      await sleep(400);
      expect(answered).toBe(false);
      s.lockFlag("alive", false);
      const r = await reply;
      expect(r.result.isError).toBeUndefined();
      expect(text(r)).toContain("내렸다");
    });
  }

  it("제한 시간 안에 확인하지 못하면 잠금을 풀지 말라고 답하고 다시 부르면 확인한다", async () => {
    const s = await borrowed();
    s.lockFlag("alive", true);
    const r = await s.tool("desktop_release");
    expect(r.result.isError).toBe(true);
    expect(text(r)).toContain("풀지 말고");
    expect((await s.tool("desktop_release")).result.isError).toBe(true);
    s.lockFlag("alive", false);
    const again = await s.tool("desktop_release");
    expect(again.result.isError).toBeUndefined();
    expect(text(again)).toContain("확인했다");
  });

  it("기동이 도중에 끊긴 직후에는 뒤늦게 뜰 수 있다고 답한다", async () => {
    const s = await start({ FAKE_MODE: "dropped", FAKE_LOCK: foreignLock(), DESKTOP_BLENDER_LATE_START_MS: "60000" });
    await s.handshake();
    await s.tool("desktop_lock", { task_id: "task_0409de1c7da3" });
    await s.call();
    expect(text(await s.tool("desktop_release"))).toContain("풀지 말고");
  });
});

describe("플랫폼과 무관한 불변식", () => {
  it("기본값은 15분이고 잘못된 값도 15분이다", () => {
    expect(idlePolicy({}).ms).toBe(15 * 60_000);
    for (const v of ["0", "-1", "abc"]) expect(idlePolicy({ DESKTOP_BLENDER_IDLE_MINUTES: v }).ms).toBe(15 * 60_000);
    expect(idlePolicy({ DESKTOP_BLENDER_IDLE_MINUTES: "2" }).ms).toBe(120_000);
  });

  it("원격 스크립트는 어떤 Blender 도 종료하지 않는다", () => {
    const src = fs.readFileSync("plugins/nereus-game/lib/desktop-blender/heavy-lock.mjs", "utf8");
    expect(src).not.toMatch(/Stop-Process|taskkill/);
  });
});
