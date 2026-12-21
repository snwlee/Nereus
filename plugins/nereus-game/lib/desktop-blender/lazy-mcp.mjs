// lazy-mcp - Blender 가 필요한 첫 요청까지 원격 기동을 미루는 MCP stdio 중계.
//
// 초기화·도구 목록 등은 "catalog"(Blender 에 붙지 않은 로컬 rust-blender-mcp)가 답한다.
// tools/call·resources/read 가 처음 오면 startSession() 으로 한 번만 띄우고, 클라이언트의 initialize 를 재현한 뒤 넘긴다.
import { StringDecoder } from "node:string_decoder";

const REPLAY_ID = "__lazy_initialize__";
const REPLAY_TIMEOUT_MS = 20_000;
const NEEDS_BLENDER = new Set(["tools/call", "resources/read"]);

function onLines(stream, handle) {
  const decoder = new StringDecoder("utf8");
  let buf = "";
  stream.on("data", (chunk) => {
    buf += decoder.write(chunk);
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, "");
      buf = buf.slice(i + 1);
      if (line) handle(line);
    }
  });
}

function parse(line) {
  try {
    return JSON.parse(line) ?? {};
  } catch {
    return {};
  }
}

function failureReply(request, text) {
  const base = { jsonrpc: "2.0", id: request.id };
  return request.method === "tools/call"
    ? { ...base, result: { content: [{ type: "text", text }], isError: true } }
    : { ...base, error: { code: -32000, message: text } };
}

/**
 * @param spawnCatalog () => ChildProcess (stdin·stdout 파이프)
 * @param startSession () => Promise<{ child, tunnel, stop }> — 실패하면 사용자에게 보일 메시지로 throw
 * @returns 종료 코드. 클라이언트가 stdin 을 닫거나 catalog 가 끝나면 resolve 한다.
 */
export function serveLazy({ spawnCatalog, startSession, input = process.stdin, output = process.stdout }) {
  const pending = new Map(); // Blender 가 필요한 요청 중 아직 답이 없는 것: id -> { request, sent }
  let initializeParams = null;
  let session = null; // 기동 중이거나 살아 있는 세션의 Promise. 동시 호출이 공유한다
  let live = null;

  const write = (line) => output.write(`${line}\n`);
  const send = (child, line) => child.stdin.write(`${line}\n`);

  const catalog = spawnCatalog();
  catalog.stdin.on("error", () => {});
  onLines(catalog.stdout, write);

  function drop(current, reason) {
    if (live !== current) return;
    live = null;
    session = null;
    current.stop();
    for (const [id, { request, sent }] of pending) {
      if (!sent) continue;
      pending.delete(id);
      write(JSON.stringify(failureReply(request, reason)));
    }
  }

  function attach(current) {
    return new Promise((resolve, reject) => {
      const { child, tunnel } = current;
      let ready = false;
      const fail = (message) => {
        if (ready) return drop(current, message);
        clearTimeout(timer);
        current.stop();
        reject(new Error(message));
      };
      const timer = setTimeout(() => fail("Blender MCP 서버가 초기화에 답하지 않는다"), REPLAY_TIMEOUT_MS);
      child.stdin.on("error", () => {});
      child.on("error", (e) => fail(`Blender MCP 서버를 실행하지 못했다: ${e.code ?? "error"}`));
      child.on("exit", () => fail("Blender MCP 서버가 끝났다. 다시 호출하면 새로 띄운다"));
      tunnel.on("exit", () => fail("데스크탑 터널이 끊겼다. 다시 호출하면 새로 띄운다"));
      onLines(child.stdout, (line) => {
        const message = parse(line);
        if (message.id === REPLAY_ID) {
          if (message.error) return fail(`Blender MCP 초기화 실패: ${message.error.message}`);
          clearTimeout(timer);
          ready = true;
          live = current;
          send(child, JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }));
          return resolve(current);
        }
        if (message.method === undefined) pending.delete(message.id);
        write(line);
      });
      // 토큰을 읽는 사이에 이미 끝난 터널은 exit 이벤트가 다시 오지 않는다.
      if (tunnel.exitCode !== null || tunnel.signalCode !== null) return fail("데스크탑 터널이 끊겼다. 다시 호출하면 새로 띄운다");
      send(child, JSON.stringify({ jsonrpc: "2.0", id: REPLAY_ID, method: "initialize", params: initializeParams }));
    });
  }

  function ensureSession() {
    session ??= startSession()
      .then(attach)
      .catch((error) => {
        session = null;
        throw error;
      });
    return session;
  }

  function fromClient(line) {
    const message = parse(line);
    if (message.method === "initialize") initializeParams = message.params;
    if (NEEDS_BLENDER.has(message.method) && message.id !== undefined) {
      const entry = { request: message, sent: false };
      pending.set(message.id, entry);
      ensureSession().then(
        ({ child }) => {
          if (pending.get(message.id) !== entry) return; // 기다리는 동안 취소됐다
          entry.sent = true;
          send(child, line);
        },
        (error) => {
          if (pending.get(message.id) !== entry) return;
          pending.delete(message.id);
          write(JSON.stringify(failureReply(message, error.message)));
        },
      );
      return;
    }
    if (message.method === "notifications/cancelled") {
      const entry = pending.get(message.params?.requestId);
      if (entry) {
        pending.delete(message.params.requestId);
        if (entry.sent && live) send(live.child, line);
        return;
      }
    }
    // 서버가 보낸 요청에 대한 클라이언트의 응답은 살아 있는 세션 것이다.
    if (message.method === undefined && message.id !== undefined && live) return send(live.child, line);
    send(catalog, line);
  }

  return new Promise((resolve) => {
    const finish = (code) => {
      live?.stop();
      catalog.kill();
      resolve(code);
    };
    onLines(input, fromClient);
    input.on("end", () => finish(0));
    input.on("error", () => finish(0));
    catalog.on("error", () => finish(70));
    catalog.on("exit", (code) => finish(code ?? 70));
  });
}
