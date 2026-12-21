// 지연 기동 통합 테스트. 실제 래퍼를 띄우되 ssh 와 rust-blender-mcp 는 PATH·환경변수로 가짜를 끼운다(원격 접속 없음).
import { afterEach, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.resolve("plugins/nereus-game/lib/desktop-blender/desktop-blender.mjs");

const FAKE_SSH = `#!/usr/bin/env node
const fs = require("node:fs");
const cmd = process.argv[process.argv.length - 1];
const mode = process.env.FAKE_MODE || "online";
const kind = cmd.includes("blender-hold") ? "launch" : cmd.includes("Get-Content -Raw") ? "token" : "check";
fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ kind, pid: process.pid }) + "\\n");
if (mode === "offline") process.exit(255);
if (kind === "check") process.stdout.write(mode === "locked" ? "LOCKED\\nfd3d worker task_123 analyze\\nstart 2026-12-22T08:37:16\\n" : "ok\\n");
const tokenDelay = mode === "shorttunnel" ? 300 : 0;
if (kind === "token") setTimeout(() => process.stdout.write(JSON.stringify({ pid: 1, token: "T0KEN", tcp: "127.0.0.1:" + process.env.DESKTOP_BLENDER_PORT })), tokenDelay);
if (kind === "launch") {
  setTimeout(() => process.stdout.write(mode === "portbusy" ? "PORT_BUSY 1\\n" : "READY 1 C:\\\\i\\\\1.json\\n"), Number(process.env.FAKE_DELAY || 0));
  if (mode !== "shorttunnel") setInterval(() => {}, 1000);
}
`;

const FAKE_MCP = `#!/usr/bin/env node
const fs = require("node:fs");
const connect = process.argv[process.argv.indexOf("--connect") + 1];
const real = process.env.BMCP_TOKEN === "T0KEN";
fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify({ kind: real ? "mcp" : "catalog", pid: process.pid }) + "\\n");
let buf = "", initialized = false;
process.stdin.on("data", (c) => {
  buf += c;
  let i;
  while ((i = buf.indexOf("\\n")) >= 0) {
    const m = JSON.parse(buf.slice(0, i));
    buf = buf.slice(i + 1);
    if (m.method === "notifications/initialized") initialized = true;
    if (m.id === undefined) continue;
    const result = m.method === "tools/list" ? { tools: [{ name: "scene" }] }
      : m.method === "tools/call" ? { content: [{ type: "text", text: [real, initialized, connect].join(" ") }] }
      : {};
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: m.id, result }) + "\\n");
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

async function until(fn: () => boolean, ms = 5000) {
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
  fs.writeFileSync(logFile, "");
  const port = env.DESKTOP_BLENDER_PORT ?? String(await freePort());
  const child: ChildProcess = spawn(process.execPath, [SCRIPT, "mcp"], {
    stdio: ["pipe", "pipe", "pipe"],
    env: {
      ...process.env,
      PATH: `${dir}${path.delimiter}${process.env.PATH}`,
      RUST_BLENDER_MCP_BIN: path.join(dir, "bmcp"),
      FAKE_LOG: logFile,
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
  child.stderr!.resume();
  const exited = new Promise<number | null>((r) => child.on("exit", r));
  const log = () =>
    fs.readFileSync(logFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { kind: string; pid: number });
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
  const sshCalls = () => log().filter((e) => ["check", "launch", "token"].includes(e.kind));
  const call = () => request("tools/call", { name: "scene", arguments: {} });
  return { child, exited, messages, send, request, handshake, call, count, sshCalls, log, port };
}

const text = (m: Msg) => m.result.content[0].text as string;

describe("desktop-blender mcp 지연 기동", () => {
  it("initialize 와 tools/list 만으로는 ssh 를 실행하지 않는다", async () => {
    const s = await start();
    await s.handshake();
    const list = await s.request("tools/list");
    expect(list.result.tools).toHaveLength(1);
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
    expect((await s.request("tools/list")).result.tools).toHaveLength(1);
    await s.call();
    expect(s.count("check")).toBe(2);
    expect(s.count("launch")).toBe(0);
  });

  it("heavy-lock 이 잡혀 있으면 띄우지 않고 소유자를 알려 준다", async () => {
    const s = await start({ FAKE_MODE: "locked" });
    await s.handshake();
    const r = await s.call();
    expect(r.result.isError).toBe(true);
    expect(text(r)).toContain("fd3d worker task_123");
    expect(s.count("launch")).toBe(0);
  });

  it("heavy-lock 소유자가 이 세션이면 띄운다", async () => {
    const s = await start({ FAKE_MODE: "locked", DESKTOP_BLENDER_LOCK_OWNER: "task_123" });
    await s.handshake();
    await s.call().then((r) => expect(r.result.isError).toBeUndefined());
    expect(s.count("launch")).toBe(1);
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
