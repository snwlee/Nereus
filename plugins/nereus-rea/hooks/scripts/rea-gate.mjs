// rea 권한 게이트 (PreToolUse).
//
// 막는 것: 사람이 만든 유효한 권한 기록 없이 rea 를 부르는 것, 기록의 대상·출력·오리진·모드 밖으로 넓히는 것,
// 그리고 에이전트가 기록·서명·게이트 설정·설치된 플러그인을 스스로 만들거나 바꾸는 것.
//
// 위협 모델: 자율 에이전트의 사고를 막는다. 사람이 거짓 기록을 쓰는 것, 인코딩을 바꿔 피하는 것,
// 기록 뒤 대상 파일을 바꿔치기하는 것은 막지 못한다(design.md "위협 모델", safety.md).
//
// lib 는 동적 import 한다 — 불러오기에 실패해도 진입점이 살아서 rea 호출을 막을 수 있게.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

let lib;
let libError;
try {
  const [tools, authz, protect] = await Promise.all([import("../../lib/rea-tools.mjs"), import("../../lib/authz.mjs"), import("../../lib/protect.mjs")]);
  lib = { ...tools, ...authz, ...protect };
} catch (e) {
  libError = e;
}

const PREFIX = "[nereus-rea] 사람의 권한 기록이 필요한 정책 차단입니다. rea 등록·설정 문제가 아니니 복구·재설치를 시도하지 마세요.";
const HOW = "사람이 프롬프트에서 `! node <nereus-rea>/lib/cli.mjs authz init …` 로(또는 자기 터미널에서) 기록을 만든다.";
const PASS = Object.freeze({ block: false, reason: "" });

const WRITE_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);
const SHELL_TOOLS = new Set(["Bash", "PowerShell"]);
/** 다른 MCP 서버의 파일 쓰기 도구로 보이는 이름. */
const MCP_WRITE = /write|edit|create|move|copy|save|put|append|replace|patch|delete|remove|rename/i;
/** 다른 MCP 서버의 셸 실행 도구로 보이는 이름과 명령이 드는 키 — Bash 와 같이 판정한다. */
const MCP_SHELL = /process|shell|exec|command|terminal|run|bash|cmd/i;
const SHELL_KEYS = ["command", "cmd", "input", "script", "code", "shell_command"];
/** 읽기만 하는 MCP 도구 이름. */
const MCP_READ = /(^|_|-)(read|get|list|search|view|stat|info|find|grep|head|tail|query|describe|show|fetch)/i;
const CONSOLE_TOOLS = new Set(["execute_rizin_command", "rizin_debug_command", "cutter_command", "gdb_console"]);
// rizin 의 `!cmd` 는 백틱 안에서도 돈다 — 위치와 무관하게 막는다.
const SHELL_ESCAPE = /!|`|\||#!|\b(shell|pipe|python|py|source|r2pipe)\b|\b(system|popen|execl|execlp|execle|execv|execvp|execve|fork|dlopen)\s*\(|\$_shell/i;
// gdb: 셸·코드 실행은 줄 첫 명령어(!·|·shell·pipe·python·pi·guile·source)나 $_shell·system( 로만 일어난다.
// `p x != 0`·`p/x a|b`·`info source` 같은 평범한 식은 통과시킨다. rizin·cutter 는 ! 가 어디서든 돌아 엄격하게 둔다.
const GDB_ESCAPE = /^\s*(!|\||shell\b|pipe\b|python\b|py\b|pi\b|python-interactive\b|guile\b|gu\b|source\b|interpreter-exec\b)|\$_shell|\b(system|popen|execl|execlp|execle|execv|execvp|execve|fork|dlopen)\s*\(/im;

const slash = (p) => String(p ?? "").replace(/\\/g, "/");
const unescape = (s) => String(s ?? "").replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

function editTexts(ti) {
  const edits = Array.isArray(ti.edits) ? ti.edits : [];
  return [ti.content, ti.old_string, ti.new_string, ti.new_source, ...edits.flatMap((e) => [e?.old_string, e?.new_string])].filter((x) => typeof x === "string");
}

function under(file, root) {
  if (!root) return false;
  const f = slash(path.resolve(file)).toLowerCase();
  const r = slash(path.resolve(root)).replace(/\/$/, "").toLowerCase();
  return f === r || f.startsWith(`${r}/`);
}

function readFileSafe(file) {
  try { return fs.readFileSync(file, "utf8"); } catch { return undefined; }
}

/** 편집 뒤의 파일 내용. 계산할 수 없으면 undefined. */
function contentAfter(ti, before) {
  if (typeof ti.content === "string") return ti.content;
  if (before === undefined) return undefined;
  let text = before;
  const edits = Array.isArray(ti.edits) ? ti.edits : [ti];
  for (const e of edits) {
    if (typeof e?.old_string !== "string" || typeof e?.new_string !== "string") return undefined;
    text = e.replace_all ? text.split(e.old_string).join(e.new_string) : text.replace(e.old_string, e.new_string);
  }
  return text;
}

function reaGateOf(text) {
  try { return JSON.stringify(JSON.parse(unescape(text))?.reaGate ?? null); } catch { return undefined; }
}

/** 게이트 설정이 바뀌는지. 전후를 계산할 수 없으면 글자로 판정한다(닫힌 쪽). */
function changesGateConfig(file, ti, readFile) {
  const before = readFile(file);
  const after = contentAfter(ti, before);
  const b = before === undefined ? "null" : reaGateOf(before);
  const a = after === undefined ? undefined : reaGateOf(after);
  if (a !== undefined && b !== undefined) return a !== b;
  return /reaGate|enforce/.test(unescape(editTexts(ti).join("\n"))) || /reaGate/.test(before ?? "");
}

/** Claude 설정에서 이 게이트를 끌 수 있는 부분: nereus-rea 플러그인 활성값·disableAllHooks. */
function settingsState(text) {
  try {
    const j = JSON.parse(text);
    const plugins = Object.entries(j?.enabledPlugins ?? {}).filter(([k]) => /^nereus-rea@/.test(k));
    return JSON.stringify({ plugins, disable: j?.disableAllHooks ?? null });
  } catch {
    return undefined;
  }
}

function changesClaudeSettings(file, ti, readFile) {
  const before = readFile(file);
  const after = contentAfter(ti, before);
  const b = before === undefined ? settingsState("{}") : settingsState(before);
  const a = after === undefined ? undefined : settingsState(after);
  if (a !== undefined && b !== undefined) return a !== b;
  // 전후를 계산할 수 없으면 글자로(닫힌 쪽).
  return /nereus-rea|disableAllHooks|enabledPlugins/i.test(unescape(editTexts(ti).join("\n"))) || /nereus-rea/.test(before ?? "");
}

/** 1단계: 기본 쓰기 도구의 보호 위치 쓰기. 설정 파일은 편집 전후를 비교해 게이트에 닿는 변경만 막는다. */
function protectedWrite(name, ti, { cwd, pluginRoot, userConfig, readFile }) {
  if (!WRITE_TOOLS.has(name)) return null;
  const raw = ti.file_path ?? ti.notebook_path;
  if (!raw) return null;
  const file = slash(path.resolve(cwd, String(raw)));
  const loc = lib.protectedLocation(file, { cwd, pluginRoot, userConfig });
  if (!loc) return null;
  if (loc.why === "config") return changesGateConfig(file, ti, readFile) ? lib.WHY.config : null;
  if (loc.why === "settings" && loc.kind === "file" && !/managed-settings|\/etc\/claude-code\//i.test(file)) {
    return changesClaudeSettings(file, ti, readFile) ? "훅 전체·nereus-rea 를 끄는 설정 변경은 사람만 한다." : null;
  }
  return lib.WHY[loc.why];
}

function rootsOf(record, base) {
  const paths = (record.targets ?? []).filter((t) => t?.path).map((t) => t.path);
  const origins = new Set([
    ...(record.targets ?? []).filter((t) => t?.url).map((t) => lib.originOf(t.url)),
    ...(record.origins ?? []).map((o) => lib.originOf(o)),
  ].filter(Boolean));
  return {
    target: [...paths, ...(record.aux ?? [])],
    output: [...(record.outputs ?? []), path.join(base, ".nereus", "rea", "out")],
    origins,
  };
}

function loopback(v) {
  const s = String(v);
  let host;
  try { host = new URL(/^[a-z]+:\/\//i.test(s) ? s : `http://${s}`).hostname; } catch { return false; }
  return ["localhost", "127.0.0.1", "[::1]", "::1"].includes(host);
}

const FLAG = { target: "--target 또는 --aux", output: "--output", url: "--origin 또는 --target <URL>", endpoint: "(로컬 주소만 허용)" };
const ABS = /^(\/(?!\/)|~|[A-Za-z]:[\\/])/;
const URLISH = /^[a-z][a-z0-9+.-]*:\/\//i;
const ARGV_KEYS = new Set(["argv", "args", "arguments"]);

function checkValue(cls, x, roots, cwd) {
  if (cls === "target") return lib.inScope(x, { roots: roots.target, cwd });
  if (cls === "output") return lib.inScope(x, { roots: roots.output, cwd });
  if (cls === "url") { const o = lib.originOf(x); return o !== null && roots.origins.has(o); }
  if (cls === "endpoint") return loopback(x);
  return true;
}

/** 7단계: 입력을 깊이 훑어 잎 키 이름으로 판정. 첫 위반을 돌려준다. */
function scopeViolation(tool, input, roots, cwd) {
  const stack = [input];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    for (const [k, v] of Object.entries(node)) {
      const cls = lib.classifyKey(tool, k);
      for (const x of Array.isArray(v) ? v : [v]) {
        if (cls === "endpoint" && x && typeof x === "object") {
          if (typeof x.address === "string" && !loopback(x.address)) return `${k}.address=${x.address} 는 로컬 주소가 아니다.`;
          continue;
        }
        if (x && typeof x === "object") { stack.push(x); continue; }
        if (typeof x !== "string") continue;
        // 실행 인자 배열 안의 경로·URL 도 본다.
        // 실행 인자: --opt=/path · -f/path 처럼 붙은 값도 본다.
        const val = cls === "ignore" && ARGV_KEYS.has(k) ? (/(?:^|=|^-[A-Za-z])((?:\/(?!\/)|~|[A-Za-z]:[\\/]|[a-z][a-z0-9+.-]*:\/\/).*)$/i.exec(x)?.[1] ?? x) : x;
        const c = cls === "ignore" && ARGV_KEYS.has(k) ? (URLISH.test(val) ? "url" : ABS.test(val) ? "target" : "ignore") : cls;
        if (!checkValue(c, val, roots, cwd)) return `${k}=${x} 는 기록 범위 밖이다. 사람이 기록을 다시 만들 때 ${FLAG[c]} 로 넣는다.`;
      }
    }
  }
  return null;
}

const OUTPUT_FLAG = /^--?(o|out|output|output-dir|output-directory|output-root|save|save-path|snapshot|snapshot-path)$/;
const PATHISH = (v) => ABS.test(v) || /^\.\.?([/\\]|$)/.test(v) || /[/\\]/.test(v);

/** 8단계: CLI 인자. 위치 인자·일반 옵션 값은 대상, 출력 옵션 값은 출력, URL 은 오리진. */
function cliViolation(call, roots, cwd, cdSeen) {
  const a = call.args;
  for (let i = 0; i < a.length; i++) {
    let flag = null;
    let val = a[i];
    // 리다이렉트(2>/dev/null · > 파일 · 2>&1)는 rea 인자가 아니다 — 파일 쓰기는 보호 검사가 본다.
    if (/^(\d*|&)(>>?|<)/.test(val)) { if (/^(\d*|&)(>>?|<)$/.test(val)) i++; continue; }
    const shortOut = /^-o(.+)$/.exec(val);
    if (shortOut) { flag = "-o"; val = shortOut[1]; } else if (val.startsWith("-")) {
      const eq = val.indexOf("=");
      if (eq < 0) { if (OUTPUT_FLAG.test(val) && a[i + 1] !== undefined) { flag = val; val = a[++i]; } else continue; }
      else { flag = val.slice(0, eq); val = val.slice(eq + 1); }
    }
    // $HOME 은 풀고, 그 밖의 변수가 든 경로는 위치를 알 수 없다.
    val = val.replace(/^\$\{?HOME\}?(?=[/\\]|$)/, os.homedir());
    if (/\$/.test(val) && (PATHISH(val) || val.startsWith("$"))) return `인자 ${val} 의 변수는 풀 수 없다. 절대경로로 쓴다.`;
    if (URLISH.test(val)) {
      if (!checkValue("url", val, roots, cwd)) return `URL ${val} 는 기록의 오리진 밖이다. 사람이 --origin 으로 넣는다.`;
      continue;
    }
    if (!PATHISH(val)) continue;
    const cls = flag && OUTPUT_FLAG.test(flag) ? "output" : "target";
    // ./ ../ ~ 나 절대경로가 아닌 a/b 꼴 대상 값은 디스크에 있을 때만 경로다(json/compact 같은 값).
    // cd 가 있으면 어디 기준인지 모르고, 출력 값은 아직 없는 게 보통이라 이 예외를 쓰지 않는다.
    if (cls === "target" && !cdSeen && !ABS.test(val) && !/^\.\.?([/\\]|$)/.test(val) && !fs.existsSync(path.resolve(cwd, val))) continue;
    const abs = val.startsWith("~") ? path.join(os.homedir(), val.slice(1)) : val;
    if (cdSeen && !ABS.test(val)) return `명령 안에 cd 가 있어 상대경로 ${val} 의 위치를 알 수 없다. 절대경로로 쓴다.`;
    if (!checkValue(cls, abs, roots, cwd)) return `인자 ${val} 는 기록의 ${cls === "output" ? "출력" : "대상"} 밖이다. 사람이 기록을 다시 만들 때 ${FLAG[cls]} 로 넣는다.`;
  }
  return null;
}

/**
 * @param {{tool_name?:string, tool_input?:object}} input
 * @param {{record?:object|null, recordError?:string, settings?:{enforce?:string}, cwd?:string, root?:string, now?:Date,
 *          pluginRoot?:string, userConfig?:string, readFile?:(f:string)=>string|undefined}} opts
 * @returns {{block:boolean, reason:string}}
 */
export function reaGate(input, { record = null, recordError, settings = { enforce: "block" }, cwd = process.cwd(), root, now = new Date(), pluginRoot, userConfig, readFile = readFileSafe } = {}) {
  if (!lib) throw libError ?? new Error("nereus-rea lib 없음");
  const name = String(input?.tool_name ?? "");
  const ti = input?.tool_input ?? {};
  const hard = (why) => ({ block: true, reason: `${PREFIX}\n${why}` });
  const ctx = { cwd, pluginRoot, userConfig, posix: name !== "PowerShell" };
  const otherMcp = name.startsWith("mcp__") && !lib.isReaTool(name);
  const mcpShellKey = otherMcp && MCP_SHELL.test(name) ? SHELL_KEYS.find((k) => typeof ti[k] === "string") : undefined;
  const command = SHELL_TOOLS.has(name) ? String(ti.command ?? "") : mcpShellKey ? ti[mcpShellKey] : undefined;
  // 다른 MCP 서버의 셸 도구(start_process·interact_with_process 등)도 Bash 와 같이 본다.
  const shell = command !== undefined;

  const w = protectedWrite(name, ti, { ...ctx, readFile });
  if (w) return hard(w);
  // MCP 셸 도구는 자기 작업 디렉터리를 받는다.
  const shellCwd = mcpShellKey ? ti.cwd ?? ti.working_directory ?? ti.working_dir ?? ti.workdir ?? ti.directory : undefined;
  if (shell) { const c = lib.commandViolation(command, typeof shellCwd === "string" ? { ...ctx, cwd: path.resolve(cwd, shellCwd) } : ctx); if (c) return hard(c); }
  if (otherMcp && !shell && !(MCP_READ.test(name.split("__").at(-1)) && !MCP_WRITE.test(name.split("__").at(-1)))) {
    const m = lib.inputViolation(ti, ctx);
    if (m) return hard(m);
  }

  const enforce = settings?.enforce ?? "block";
  if (enforce === "off") return PASS;
  const soft = (why) => ({ block: enforce === "block", reason: `${PREFIX}\n${why}` });

  const mcp = lib.isReaTool(name);
  const cliCalls = shell ? lib.reaCalls(command, { posix: name !== "PowerShell" }) : [];
  if (!mcp && cliCalls.length === 0) return PASS;
  if (cliCalls.some((c) => c.kind === "typo")) return soft("공식 패키지 이름은 `rea-agents` 다(morluto/rea). 비슷한 이름의 패키지는 쓰지 않는다.");

  if (!record) return soft(`${recordError ? `권한 기록을 읽지 못했다: ${recordError}` : "권한 기록(.nereus/rea/authorization.json)이 없다."}\n${HOW}`);
  const v = lib.validate(record, { now });
  if (!v.ok) return soft(`권한 기록이 무효다: ${v.reasons.join("; ")}\n${HOW}`);
  const roots = rootsOf(record, root ?? cwd);

  if (mcp) {
    const entry = lib.toolEntry(name);
    if (!entry) return soft(`분류표에 없는 rea 도구다(${name}). rea 버전이 바뀌었다는 뜻이다 — 관리자가 scripts/probe-tools.mjs → scripts/build-tool-table.mjs 로 표를 갱신해 배포한다.`);
    if (entry.runtime && record.mode !== "runtime") return soft(`${entry.name} 는 대상을 실행·접속하는 런타임 도구다. 기록의 mode 가 runtime 이어야 한다.`);
    if (CONSOLE_TOOLS.has(entry.name)) {
      const cmdText = String(ti.command ?? "");
      if (entry.name === "gdb_console" ? GDB_ESCAPE.test(cmdText) : SHELL_ESCAPE.test(cmdText)) return soft(`${entry.name} 의 셸 탈출(!·백틱·shell·pipe·python·|)은 쓰지 않는다 — 호스트 명령은 Bash 로, 게이트를 거쳐서.`);
      // 콘솔 안에서 여는·쓰는 파일(o·wtf·file·dump 등)도 기록 범위 안이어야 한다.
      // /x · /r · /10xb 는 형식 지정자·검색 명령이다(gdb p /x · rizin /x 9090).
      const outside = cmdText.split(/[\s;'"]+/).find((x) => ABS.test(x) && !/^\/\d*[a-z]{1,2}$/i.test(x) && !lib.inScope(x, { roots: [...roots.target, ...roots.output], cwd }));
      if (outside) return soft(`${entry.name} 명령의 경로 ${outside} 는 기록의 대상·출력 밖이다.`);
    }
    const s = scopeViolation(entry.name, ti, roots, cwd);
    return s ? soft(s) : PASS;
  }

  const cdSeen = /(^|[;&|(\s])(cd|pushd|Set-Location)\s/i.test(String(command ?? ""));
  for (const call of cliCalls) {
    if (call.sub === "mcp") return soft("Bash 로 rea MCP 서버를 띄우지 않는다 — 도구별 검사를 거치지 않는다. 공식 플러그인(rea@rea)의 MCP 를 쓴다.");
    if (call.version !== undefined && !/^7(\.|$)/.test(call.version)) return soft(`rea-agents@${call.version} 대신 \`rea-agents@7\` 로 고정한다(분류표는 7.x 기준).`);
    const entry = lib.toolEntry(`mcp__rea__${String(call.sub).replace(/-/g, "_")}`);
    if (record.mode !== "runtime" && (!entry || entry.runtime)) {
      return soft(entry ? `${call.sub} 는 런타임 분석이다. 기록의 mode 가 runtime 이어야 한다.` : `${call.sub} 는 분류표에 없는 하위 명령이라 런타임으로 본다. 기록의 mode 가 runtime 이어야 한다.`);
    }
    const s = cliViolation(call, roots, cwd, cdSeen);
    if (s) return soft(s);
  }
  return PASS;
}

/** 가장 가까운 상위 디렉터리의 권한 기록. 없으면 record=null, 깨졌으면 recordError. root 는 기록이 있는 프로젝트 루트. */
export function readRecord(cwd) {
  let dir = path.resolve(cwd);
  for (;;) {
    const file = path.join(dir, ".nereus", "rea", "authorization.json");
    let raw;
    try { raw = fs.readFileSync(file, "utf8"); } catch (e) {
      if (e?.code !== "ENOENT" && e?.code !== "ENOTDIR") return { record: null, recordError: String(e.message), root: dir };
      const up = path.dirname(dir);
      if (up === dir) return { record: null, root: path.resolve(cwd) };
      dir = up;
      continue;
    }
    try { return { record: JSON.parse(raw), root: dir }; } catch (e) { return { record: null, recordError: String(e.message), root: dir }; }
  }
}

// lib 가 없거나 판정이 죽었을 때: rea 호출이나 보호 대상 쓰기로 보이면 막는다.
const LOOKS = /^mcp__(plugin_[a-z0-9-]+_)?rea(\d+|[-_][a-z0-9_-]*)?__|rea-agents|(^|[\s;&|(`'"])rea\s+[a-z-]|\.nereus|reaGate|nereus-rea|disableAllHooks|authz|parity\s+sign|\.claude|\.config[/\\]nereus|installed_plugins|plugins[/\\]cache/;

/** 심볼릭 링크·특수문자가 든 경로로 불려도 진입점을 알아본다(실제 경로로 비교). */
function invokedDirectly() {
  if (!process.argv[1]) return false;
  try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
}

if (invokedDirectly()) {
  let raw = "";
  process.stdin.on("data", (c) => (raw += c));
  process.stdin.on("end", () => {
    let input;
    try { input = JSON.parse(raw); } catch { process.exit(0); }
    try {
      const cwd = input?.cwd || process.cwd();
      const { record, recordError, root } = readRecord(cwd);
      const r = reaGate(input, {
        record, recordError, root, cwd,
        settings: lib.loadSettings({ cwd: root }),
        pluginRoot: process.env.CLAUDE_PLUGIN_ROOT,
        userConfig: lib.userConfigPath(),
      });
      if (r.block) { process.stderr.write(`${r.reason}\n`); process.exit(2); }
      // warn: exit 0 의 stderr 는 모델에게 보이지 않는다 — 추가 맥락으로 낸다.
      if (r.reason) process.stdout.write(JSON.stringify({ systemMessage: r.reason, hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: r.reason } }));
      process.exit(0);
    } catch (e) {
      const hit = LOOKS.test(String(input?.tool_name ?? "")) || LOOKS.test(JSON.stringify(input?.tool_input ?? {}));
      if (hit) process.stderr.write(`${PREFIX}\n게이트 내부 오류로 막았다: ${e?.message ?? e}\n`);
      process.exit(hit ? 2 : 0);
    }
  });
}
