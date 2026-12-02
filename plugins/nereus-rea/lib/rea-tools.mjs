// rea 판별·도구 분류·설정 — 게이트(hooks/scripts/rea-gate.mjs)와 CLI(lib/cli.mjs)가 함께 쓴다.
//
// 분류는 fail-closed 다. 경로·URL 처럼 보이는 키는 기본 규칙으로 검사 대상이 되고,
// 검사하지 않는 것은 아래 IGNORE·OVERRIDES 에 이름으로 적힌 것뿐이다.
// 표(rea-7.json)는 scripts/build-tool-table.mjs 가 실측 덤프에서 만든다 — 손으로 고치지 않는다.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** 도구별 예외. 키는 `도구.키`. */
const OVERRIDES = {
  "export_evidence_bundle.path": "output",
  "import_evidence_bundle.path": "output",
  "export_build_environment.directory": "output",
  "check_build_task.directory": "target",
  "inspect_gpu_code_objects.targets": "ignore",
  "extract_uefi_firmware.target": "ignore",
  "measure_build_task.bundle": "target",
};
/** 호스트 파일시스템 경로가 아닌 키(장치 안 경로·프로젝트 안 경로·인텐트). */
const IGNORE = new Set(["device_path", "unit_path", "parent_unit_path", "data_uri"]);
const OUTPUT = new Set(["output_directory", "output_root", "save_path", "snapshot_path", "directory", "package_tarball"]);
const URL_KEYS = new Set(["url", "start_url", "origin", "origins", "importer_url", "allowed_origins"]);

/**
 * 키 하나의 검사 클래스.
 * @param {string} tool 접두 없는 rea 도구 이름
 * @param {string} key 잎 키 이름
 * @returns {"target"|"output"|"url"|"endpoint"|"ignore"}
 */
export function classifyKey(tool, key) {
  const o = OVERRIDES[`${tool}.${key}`];
  if (o) return o;
  if (IGNORE.has(key) || key.startsWith("max_")) return "ignore";
  if (/(^|_)endpoint$/.test(key) || key === "remote") return "endpoint";
  if (URL_KEYS.has(key) || /(^|_)(url|urls|uri|origin|origins)$/.test(key)) return "url";
  if (OUTPUT.has(key) || /_tarball$/.test(key)) return "output";
  if (/(^|_)(path|paths|root|roots|dir|directory|executable|program)$/.test(key)) return "target";
  return "ignore";
}

const RUNTIME = /adb|frida|rizin|cutter|gdb|debug|browser|web_page|web_session|web_screenshot|web_execution|webmcp|web_bundle|electron_(targets|page|scenario)|javascript_runtime|native_calls|native_ui|process_scenario|build_computer|build_capture|build_task|build_consent/;
const STATIC_EXCEPT = new Set(["inspect_elf_debug_link", "inspect_electron_fuses", "compare_process_captures"]);

/** 이름 패턴 또는 엔드포인트 키로 런타임(대상을 실행·접속) 도구인지. */
export function isRuntimeTool(name, keys) {
  if (STATIC_EXCEPT.has(name)) return false;
  return RUNTIME.test(name) || keys.some((k) => classifyKey(name, k) === "endpoint");
}

// 서버 이름: rea · rea_dev · rea-agents · rea2 · plugin_rea_rea. realtime·readwise 는 아니다.
const MCP = /^mcp__(plugin_[a-z0-9-]+_)?rea(\d+|[-_][a-z0-9_-]*?)?__(.+)$/;

/** rea MCP 도구 이름인지. `realtime`·`readwise` 같은 서버는 아니다. */
export function isReaTool(name) {
  return MCP.test(String(name ?? ""));
}

let cached;
function table() {
  cached ??= JSON.parse(fs.readFileSync(new URL("./rea-7.json", import.meta.url), "utf8"));
  return cached;
}

/** 분류표 항목. 표에 없으면 null(=rea 버전이 바뀌었다). */
export function toolEntry(mcpName) {
  const m = MCP.exec(String(mcpName ?? ""));
  if (!m) return null;
  const t = table().tools[m[3]];
  return t ? { name: m[3], ...t } : null;
}

// ── Bash 판별 ────────────────────────────────────────────────
//
// 목표는 에이전트가 평범하게 쓰는 셸 형태(루프·조건·서브셸·래퍼·원격 실행)를 놓치지 않는 것이다.
// 의도적인 인코딩·간접 실행은 범위 밖이다(design.md "위협 모델").

const MANAGE = new Set(["setup", "doctor", "update", "uninstall", "help", "--help", "-h", "--version", "-v"]);
const TYPO = new Set(["rea-agent", "rea_agents", "reaagents"]);
const SEPS = ["&&", "||", "$(", ";", "|", "\n", "(", ")", "&", "`"];
const KEYWORDS = new Set(["if", "then", "else", "elif", "do", "while", "until", "{", "}", "!", "time", "nohup", "xvfb-run", "parallel", "watch", "stdbuf", "doas", "unbuffer"]);
const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh", "fish"]);
/** 따옴표로 묶인 인자를 명령으로 실행하는 도구 — 그 인자만 다시 판별한다(grep "rea analyze" 같은 문자열 오탐 방지). */
const REMOTE = new Set(["ssh", "docker", "podman", "kubectl", "su", "eval", "nsenter", "chroot", "runuser", "script", "wsl", "distrobox", "toolbox", "lxc", "machinectl", "systemd-run", "setsid", "screen", "tmux", "flatpak-spawn"]);
const RUNNERS = new Set(["npx", "bunx", "dlx", "exec", "x", "-p", "--package"]);
/** 첫 위치가 아닌 `rea` 뒤에 오면 하위 명령으로 보는 모양: kebab 이름이나 알려진 단어. */
const SUBCOMMAND = /^([a-z][a-z0-9]*(-[a-z0-9]+)+|mcp|browser|frida|adb|gdb|rizin|environment|capture|analyze|inspect|observe)$/;

// 본문을 실행하지 않고 데이터로 받는 명령: 파일 쓰기(cat·tee)와 커밋·PR 메시지(git commit -F -·gh … --body-file -).
const FILE_WRITERS = new Set(["cat", "tee", "git", "gh", "glab"]);

/** heredoc: 데이터로 받는 명령(cat·tee·git·gh)의 본문은 걷어 내고, 인터프리터·셸에 먹이는 본문은 명령으로 남긴다. */
export function stripHeredocs(text) {
  return text.replace(/(^|\n)([^\n]*?)(<<-?[ \t]*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\4)([^\n]*)\n([\s\S]*?)\n[ \t]*\5[ \t]*(?=\n|$)/g,
    (all, nl, pre, op, q, tag, rest, body) => {
      // 줄 전체가 아니라 heredoc 이 붙은 조각의 명령: mkdir -p d && cat > d/a.md <<EOF · git commit -m "$(cat <<EOF
      const own = pre.split(/&&|\|\||;|\||\$\(|\(|`/).at(-1);
      const first = own.trim().split(/\s+/).find((w) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(w) && !["sudo", "env", "command"].includes(w)) ?? "";
      // cat <<EOF | bash 처럼 본문이 파이프로 다른 명령에 들어가면 명령으로 남긴다.
      const piped = /(^|[^|])\|(?!\|)/.test(rest);
      if (!FILE_WRITERS.has(first.replace(/^.*[/\\]/, "")) || piped) return `${nl}${pre}${op}${rest}\n${body}`;
      // 따옴표 없는 태그(<<EOF)는 본문의 $(…)·백틱을 실행한다 — 그 치환만 명령으로 남긴다.
      return q ? `${nl}${pre}${op}${rest}` : `${nl}${pre}${op}${rest}${substitutions(body).map((x) => `\n${x}`).join("")}`;
    });
}

/**
 * 따옴표를 지키며 토큰·구분자로 나눈다. 반환: 조각(토큰 배열)의 배열.
 * @param {string} command
 * @param {{posix?: boolean}} [opts] posix=false 면(PowerShell) 역슬래시를 이스케이프로 보지 않는다 — 경로 구분자다.
 */
export function shellSegments(command, { posix = true } = {}) {
  const segs = [[]];
  let cur = null;
  const push = () => { if (cur !== null) segs[segs.length - 1].push(cur); cur = null; };
  const text = stripHeredocs(String(command ?? ""));
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "'") {
      const end = text.indexOf("'", i + 1);
      const j = end < 0 ? text.length : end;
      cur = (cur ?? "") + text.slice(i + 1, j);
      i = j;
      continue;
    }
    if (c === '"') {
      // 큰따옴표 안의 \" \\ \$ \` 는 이스케이프다 — 첫 \" 에서 닫으면 뒤 명령을 삼킨다.
      let j = i + 1;
      let buf = "";
      while (j < text.length && text[j] !== '"') {
        if (posix && text[j] === "\\" && j + 1 < text.length && '"\\$`\n'.includes(text[j + 1])) { buf += text[j + 1]; j += 2; continue; }
        buf += text[j++];
      }
      cur = (cur ?? "") + buf;
      i = j;
      continue;
    }
    // 토큰 첫머리의 # 는 줄 끝까지 주석이다(주석 안의 ' 가 뒤 줄을 삼키지 않게).
    if (c === "#" && cur === null) { const nl = text.indexOf("\n", i); i = nl < 0 ? text.length : nl - 1; continue; }
    if (posix && c === "\\" && i + 1 < text.length) { cur = (cur ?? "") + text[++i]; continue; }
    const sep = SEPS.find((x) => text.startsWith(x, i));
    if (sep) { push(); segs.push([]); i += sep.length - 1; continue; }
    if (/\s/.test(c)) { push(); continue; }
    cur = (cur ?? "") + c;
  }
  push();
  return segs.filter((x) => x.length);
}

const base = (t) => t.replace(/^.*[/\\]/, "").replace(/\.(cmd|exe|ps1|bat)$/i, "");
const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*=/;

function pkgOpts(t, pkg) {
  while (t.length && t[0].startsWith("-")) {
    const o = t.shift();
    if (o === "--") break;
    if (o === "-p" || o === "--package") pkg = t.shift();
    else if (["--prefix", "--cache", "--userconfig", "--registry", "-w", "--workspace", "-C", "--cwd", "--dir"].includes(o)) t.shift();
    else if (o.startsWith("--package=")) pkg = o.slice(10);
  }
  return pkg;
}

/** 앞의 `VAR=값`·셸 키워드·래퍼·래퍼 옵션을 벗긴다. 패키지 옵션(`-p X`)은 pkg 로 돌려준다. */
function unwrap(tokens) {
  let t = tokens.slice();
  let pkg;
  for (let guard = 0; guard < 30 && t.length; guard++) {
    if (ASSIGN.test(t[0]) || KEYWORDS.has(t[0])) { t.shift(); continue; }
    const w = base(t[0]);
    if (["bun x", "pnpm dlx", "pnpm exec", "yarn dlx", "yarn exec", "npm exec"].includes(`${w} ${t[1] ?? ""}`)) { t = t.slice(2); pkg = pkgOpts(t, pkg); continue; }
    if (w === "npx" || w === "bunx" || w === "yarn") { t.shift(); pkg = pkgOpts(t, pkg); continue; }
    if (["env", "sudo", "nice", "command", "exec", "xargs", "ionice", "chrt", "taskset"].includes(w)) {
      t.shift();
      while (t.length && (t[0].startsWith("-") || ASSIGN.test(t[0]))) {
        if (["-u", "-n", "-g", "-C", "-I", "-P", "-c", "-p"].includes(t.shift())) t.shift();
      }
      continue;
    }
    if (w === "timeout") {
      t.shift();
      while (t.length && t[0].startsWith("-")) if (["-s", "-k"].includes(t.shift())) t.shift();
      t.shift(); // 시간
      continue;
    }
    break;
  }
  return { t, pkg };
}

function splitVersion(tok) {
  const b = base(tok);
  const at = b.lastIndexOf("@");
  return at > 0 ? { name: b.slice(0, at), version: b.slice(at + 1) } : { name: b, version: undefined };
}

/** 첫 옵션 아닌 토큰이 하위 명령. 없거나 관리 명령이면 manage. */
function classify(rest, version) {
  const i = rest.findIndex((x) => !x.startsWith("-"));
  if (i < 0) return { kind: "manage", sub: rest[0], version, args: rest.slice(1) };
  const sub = rest[i];
  const args = [...rest.slice(0, i), ...rest.slice(i + 1)];
  return { kind: MANAGE.has(sub) ? "manage" : "analyze", sub, version, args };
}

const NONE = Object.freeze({ kind: "none", args: [] });
const RANK = { typo: 3, analyze: 2, manage: 1, none: 0 };

function reaAt(t, i, pkg) {
  const { name, version } = splitVersion(t[i]);
  if (TYPO.has(name)) return { kind: "typo", sub: t[i + 1], version, args: t.slice(i + 2) };
  // 버전 없는 `npx rea-agents` 는 최신을 받는다 — latest 로 본다. 설치된 `rea` 는 버전을 모른다.
  const v = version ?? (pkg ? splitVersion(pkg).version ?? "latest" : undefined) ?? (name === "rea-agents" ? "latest" : undefined);
  return classify(t.slice(i + 1), v);
}

/** 조각 하나에서 나온 rea 호출들. */
function judgeSegment(tokens, depth, opts) {
  // npx -c '…' · npm exec --call '…' 는 문자열을 명령으로 실행한다.
  if (depth < 3 && ["npx", "npm", "pnpm", "yarn", "bunx"].includes(base(tokens[0] ?? ""))) {
    const k = tokens.findIndex((x) => x === "-c" || x === "--call");
    if (k > 0 && tokens[k + 1] !== undefined) return calls(tokens[k + 1], depth + 1, opts);
    const eq = tokens.find((x) => x.startsWith("--call="));
    if (eq) return calls(eq.slice(7), depth + 1, opts);
  }
  const { t, pkg } = unwrap(tokens);
  if (!t.length) return [];
  const out = [];
  const first = base(t[0]);
  if (SHELLS.has(first) && depth < 3) {
    const i = t.findIndex((x) => /^-[a-zA-Z]*c[a-zA-Z]*$/.test(x));
    if (i >= 0 && t[i + 1] !== undefined) return calls(t[i + 1], depth + 1, opts);
  }
  const { name } = splitVersion(t[0]);
  if (TYPO.has(name) || name === "rea" || name === "rea-agents") {
    out.push(reaAt(t, 0, pkg));
  } else {
    // 다른 위치: node node_modules/rea-agents/dist/cli.js … · docker run … npx rea-agents@7 … · find -exec rea …
    for (let i = 1; i < t.length; i++) {
      const n = splitVersion(t[i]).name;
      // 패키지 이름은 실행기 바로 뒤(npx·dlx·exec·-p)나 설치 경로(node_modules/rea-agents/…)일 때만 호출이다 — npm view rea-agents 는 아니다.
      const byRunner = t.slice(Math.max(1, i - 3), i).some((x) => RUNNERS.has(base(x)) || x.startsWith("--package="));
      const isPkg = n === "rea-agents" || TYPO.has(n);
      if ((isPkg && byRunner) || /[/\\]rea-agents[/\\]/.test(t[i])) { out.push(reaAt(t, i, undefined)); break; }
      if (base(t[i]) === "rea" && SUBCOMMAND.test(t[i + 1] ?? "")) { out.push(classify(t.slice(i + 1), undefined)); break; }
    }
  }
  // 따옴표로 묶인 명령(ssh·docker exec·su -c 등의 인자)은 다시 판별한다.
  if (depth < 3 && REMOTE.has(first)) for (const x of t) if (/\s/.test(x) && /\brea\b|rea-agents|rea_agents|rea-agent\b|reaagents/.test(x)) out.push(...calls(x, depth + 1, opts));
  return out;
}

/** 토큰 안의 명령 치환 본문: 큰따옴표 안의 "$(…)"·백틱도 실행된다. 괄호는 짝을 맞춘다. */
function substitutions(tok) {
  const out = [];
  for (let i = 0; i < tok.length; i++) {
    if (tok.startsWith("$(", i)) {
      let d = 1, j = i + 2;
      for (; j < tok.length && d; j++) d += tok[j] === "(" ? 1 : tok[j] === ")" ? -1 : 0;
      out.push(tok.slice(i + 2, d ? j : j - 1));
      i = j - 1;
    } else if (tok[i] === "`") {
      const end = tok.indexOf("`", i + 1);
      out.push(tok.slice(i + 1, end < 0 ? tok.length : end));
      i = end < 0 ? tok.length : end;
    }
  }
  return out;
}

function calls(command, depth, opts) {
  return shellSegments(command, opts).flatMap((seg) => [
    ...judgeSegment(seg, depth, opts),
    ...(depth < 3 ? seg.flatMap(substitutions).flatMap((body) => calls(body, depth + 1, opts)) : []),
  ]);
}

/**
 * 명령 안의 rea 분석·오타 호출 전부. 관리 명령은 빠진다.
 * @returns {{kind:"analyze"|"typo", sub?:string, version?:string, args:string[]}[]}
 */
export function reaCalls(command, opts) {
  return calls(String(command ?? ""), 0, opts).filter((r) => r.kind === "analyze" || r.kind === "typo");
}

/**
 * Bash 명령이 rea 를 부르는지 — 가장 무거운 호출 하나.
 * @returns {{kind:"none"|"manage"|"analyze"|"typo", sub?:string, version?:string, args:string[]}}
 */
export function reaCommand(command) {
  let best = NONE;
  for (const r of calls(String(command ?? ""), 0, undefined)) if (RANK[r.kind] > RANK[best.kind]) best = r;
  return best;
}

// ── Node·설정 ────────────────────────────────────────────────

export const NODE_RANGE = "^22.23.4 || ^24.22.1 || >=26.12.1";

/** rea 7 의 engines 범위 안인지. `v` 접두 허용. */
export function nodeOk(version) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(version ?? ""));
  if (!m) return false;
  const [maj, min, pat] = m.slice(1).map(Number);
  const atLeast = (b, c) => min > b || (min === b && pat >= c);
  if (maj === 22) return atLeast(23, 4);
  if (maj === 24) return atLeast(22, 1);
  if (maj === 26) return atLeast(12, 1);
  return maj > 26;
}

const ENFORCE = ["off", "warn", "block"]; // 뒤로 갈수록 엄격

function readJsonFile(p) {
  try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return undefined; }
}

/** 사용자 층 설정 파일: `$NEREUS_HOME` · win32 `%APPDATA%\nereus` · 그 밖 `~/.config/nereus` 의 config.json */
export function userConfigPath({ env = process.env, platform = process.platform, home = os.homedir() } = {}) {
  const p = platform === "win32" ? path.win32 : path.posix;
  const dir = env.NEREUS_HOME || (platform === "win32" && env.APPDATA ? p.join(env.APPDATA, "nereus") : p.join(home, ".config", "nereus"));
  return p.join(dir, "config.json");
}

function enforceIn(readJson, file) {
  try {
    const v = readJson(file)?.reaGate?.enforce;
    return ENFORCE.includes(v) ? v : undefined;
  } catch {
    return undefined;
  }
}

/**
 * `reaGate.enforce` — 기본 block, 사용자 층이 정하고, 프로젝트 층은 **조이기만** 한다
 * (받아 온 저장소의 .nereus/config.json 이 게이트를 끌 수 없게). 깨진 층·알 수 없는 값은 무시.
 */
export function loadSettings({ cwd = process.cwd(), env = process.env, platform = process.platform, home = os.homedir(), readJson = readJsonFile } = {}) {
  const p = platform === "win32" ? path.win32 : path.posix;
  const user = enforceIn(readJson, userConfigPath({ env, platform, home })) ?? "block";
  const project = enforceIn(readJson, p.join(cwd, ".nereus", "config.json"));
  const enforce = project && ENFORCE.indexOf(project) > ENFORCE.indexOf(user) ? project : user;
  return { enforce };
}
