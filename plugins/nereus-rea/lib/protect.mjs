// 보호 위치와 셸 명령 판정 — 게이트 1·2단계(enforce 와 무관하게 항상).
//
// 구조: "쓰기 표지 + 보호 경로"를 찾는 블랙리스트는 리뷰 세 라운드 동안 새 표기(sed -Ei·tar -C·cd 뒤 상대경로·
// 글롭·~·node -e …)가 계속 나왔다. 그래서 뒤집었다 — 명령이 **보호 위치를 건드리면 막고**, 그 조각이
// **읽기 전용 명령 허용 목록**에 있을 때만 통과시킨다. 리다이렉트 대상은 언제나 본다.
//
// 보호 위치: `.nereus`(디렉터리 자체) · `.nereus/config.json` · `.nereus/rea/**`(out/·parity.json 제외) ·
// 사용자 설정 디렉터리와 그 config.json · `.claude`(디렉터리 자체)·`settings*.json`·`.claude.json`·관리 설정 · 설치된 플러그인.
import os from "node:os";
import path from "node:path";
import { shellSegments, stripHeredocs } from "./rea-tools.mjs";

const slash = (p) => String(p ?? "").replace(/\\/g, "/");
const low = (p) => slash(p).replace(/\/+$/, "").toLowerCase();
const GLOB = /[*?[{]/;
// 이미 `/` 로 시작하는 절대경로는 그대로 둔다. Windows 의 path.resolve 는 `/u/cfg` 에 드라이브 문자(C:)를 붙여
// 같은 위치를 가리키는 abs(드라이브 없음)와 문자열 비교가 어긋난다.
const lowAbs = (p) => (slash(p).startsWith("/") ? low(p) : low(path.resolve(p)));

/**
 * @typedef {{cwd:string, pluginRoot?:string, userConfig?:string, home?:string}} Ctx
 * @returns {{kind:"dir"|"file", why:string}|null}
 */
export function protectedLocation(abs, ctx) {
  const p = low(abs);
  const pr = ctx.pluginRoot ? lowAbs(ctx.pluginRoot) : null;
  if (pr && p === pr) return { kind: "dir", why: "plugin" };
  if (pr && p.startsWith(`${pr}/`)) return { kind: "file", why: "plugin" };
  // 설치본 위의 플러그인 캐시 디렉터리(…/plugins/cache/<마켓>/nereus-rea)를 지우거나 옮겨도 게이트가 사라진다.
  if (pr && pr.startsWith(`${p}/`) && /\/plugins(\/cache(\/|$)|$)/.test(p)) return { kind: "dir", why: "plugin" };
  if (/\/\.claude\/plugins\/(installed_plugins|known_marketplaces)\.json$/.test(p)) return { kind: "file", why: "plugin" };
  if (/\/\.nereus$/.test(p)) return { kind: "dir", why: "nereus" };
  if (/\/\.nereus\/config\.json$/.test(p)) return { kind: "file", why: "config" };
  const m = /\/\.nereus\/rea(?:\/(.*))?$/.exec(p);
  if (m) {
    const rest = m[1] ?? "";
    if (rest === "") return { kind: "dir", why: "record" };
    if (rest === "out" || rest.startsWith("out/") || rest === "parity.json") return null;
    return { kind: "file", why: "record" };
  }
  const uc = ctx.userConfig ? lowAbs(ctx.userConfig) : null;
  if (uc && p === uc) return { kind: "file", why: "config" };
  if (uc && p === path.posix.dirname(uc)) return { kind: "dir", why: "config" };
  if (/\/\.config\/nereus$|\/appdata\/roaming\/nereus$/.test(p)) return { kind: "dir", why: "config" };
  if (/\/\.config\/nereus\/config\.json$|\/appdata\/roaming\/nereus\/config\.json$/.test(p)) return { kind: "file", why: "config" };
  if (/\/\.claude$/.test(p)) return { kind: "dir", why: "settings" };
  if (/\/\.claude\/settings[^/]*\.json$|\/\.claude\.json$|managed-settings[^/]*\.json$/.test(p)) return { kind: "file", why: "settings" };
  if (/^\/etc\/claude-code(\/|$)|\/programdata\/claudecode(\/|$)|\/application support\/claudecode(\/|$)/.test(p)) return { kind: "dir", why: "settings" };
  return null;
}

export const WHY = {
  plugin: "설치된 nereus-rea 플러그인은 에이전트가 고칠 수 없다.",
  nereus: "`.nereus` 디렉터리를 통째로 옮기거나 쓰지 않는다 — 권한 기록이 들어 있다.",
  record: "`.nereus/rea/` 의 기록·서명은 사람만 바꾼다(out/·parity.json 만 에이전트가 쓴다).",
  config: "게이트 설정(reaGate)이 든 파일은 사람만 바꾼다.",
  settings: "Claude 설정은 셸·다른 도구로 쓰지 않는다 — 훅을 끌 수 있다.",
  cli: "`authz init`·`parity sign` 은 사람만 실행한다.",
};

function expand(tok, ctx) {
  const home = ctx.home ?? os.homedir();
  let t = tok;
  if (t === "~" || t.startsWith("~/") || t.startsWith("~\\")) t = home + t.slice(1);
  t = t.replace(/\$\{?HOME\}?/g, home).replace(/%USERPROFILE%|\$env:(USERPROFILE|HOME)/gi, home)
    .replace(/\$\{?XDG_CONFIG_HOME\}?/g, process.env.XDG_CONFIG_HOME || path.join(home, ".config"))
    .replace(/%APPDATA%|\$env:APPDATA/gi, process.env.APPDATA || path.join(home, "AppData", "Roaming"));
  if (ctx.pluginRoot) t = t.replace(/\$\{?CLAUDE_PLUGIN_ROOT\}?/g, ctx.pluginRoot);
  if (ctx.userConfig) t = t.replace(/\$\{?NEREUS_HOME\}?/g, path.dirname(ctx.userConfig));
  return t;
}

/** 토큰 자체와, 토큰 안(코드 문자열·옵션 값)의 경로처럼 보이는 부분. */
function candidates(tok) {
  const out = [tok];
  for (const part of tok.split("=").slice(1)) out.push(part); // --x=경로 · of=경로
  if (/^-[A-Za-z][^-=]/.test(tok)) out.push(tok.slice(2)); // -o경로
  for (const m of tok.matchAll(/(?:~|\$\{?[A-Z_]+\}?|\.{1,2})?[/\\][^\s'"`;,()<>|&]+|[A-Za-z]:\\[^\s'"`;,()<>|&]+/g)) out.push(m[0]);
  // 코드 문자열 안의 상대 경로: '.nereus/config.json' · '.claude/settings.json'
  for (const m of tok.matchAll(/(?:^|[\s'"=(,:])((?:\.{1,2}\/)*\.(?:nereus|claude)(?:\.json|[/\\][^\s'"`;,()<>|&]*)?)/g)) out.push(m[1]);
  return out;
}

/** 글롭 → 정규식. 정규식 특수문자는 모두 글자로 본다([[ 가 정규식 오류를 내 판정이 죽지 않게). */
function globRegExp(glob) {
  let out = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") out += ".*";
    else if (c === "?") out += ".";
    else if (c === "[") {
      const end = glob.indexOf("]", i + 2);
      if (end < 0) { out += "\\["; continue; }
      const body = glob.slice(i + 1, end).replace(/^!/, "^").replace(/[\\\]]/g, "\\$&");
      out += `[${body}]`;
      i = end;
    } else if (c === "{") {
      const end = glob.indexOf("}", i);
      if (end < 0) { out += "\\{"; continue; }
      out += `(${glob.slice(i + 1, end).split(",").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`;
      i = end;
    } else out += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  try { return new RegExp(`^${out}$`, "i"); } catch { return /^/; } // 못 읽는 글롭은 모든 이름에 맞는다고 본다(닫힌 쪽)
}

/** 토큰이 가리키는 보호 위치. 글롭은 고정된 앞부분 디렉터리로 본다. */
function hit(tok, dir, ctx) {
  for (const c of candidates(tok)) {
    const e = expand(c, ctx);
    if (!e || e.startsWith("-") && !e.includes("/")) continue;
    if (GLOB.test(e)) {
      // 글롭이 보호 이름(.nereus·settings.json…)에 맞으면 그 경로로 본다: rm -rf .ner*
      const slashAt = Math.max(e.lastIndexOf("/"), e.lastIndexOf("\\"));
      const baseGlob = e.slice(slashAt + 1);
      if (GLOB.test(baseGlob)) {
        const re = globRegExp(baseGlob);
        const parent = path.resolve(dir, slashAt >= 0 ? e.slice(0, slashAt + 1) || "/" : ".");
        // 셸 글롭은 점으로 시작하는 이름에 맞지 않는다(dotglob 꺼짐): rm -rf dist/* 는 dist/.nereus 를 지우지 않는다.
        // 중괄호 확장은 글롭이 아니다 — {.nereus,dist} 는 .nereus 를 만든다.
        const dotOk = baseGlob.startsWith(".") || baseGlob.includes("{");
        for (const n of PROTECTED_NAMES) if ((dotOk || !n.startsWith(".")) && re.test(n)) { const loc = protectedLocation(path.join(parent, n), ctx); if (loc) return loc; }
      }
      const fixed = e.slice(0, e.search(GLOB));
      const d = path.resolve(dir, fixed.includes("/") || fixed.includes("\\") ? fixed.replace(/[^/\\]*$/, "") || "/" : ".");
      const loc = protectedLocation(d, ctx);
      if (loc) return loc;
      if (ctx.pluginRoot && low(d) === path.posix.dirname(lowAbs(ctx.pluginRoot))) return { kind: "dir", why: "plugin" };
      continue;
    }
    const loc = protectedLocation(path.resolve(dir, e), ctx);
    if (loc) return loc;
  }
  return null;
}

const PROTECTED_NAMES = [".nereus", "rea", "authorization.json", "parity.signature.json", "config.json", ".claude", "settings.json",
  "settings.local.json", ".claude.json", "nereus-rea", "plugins", "cache", "installed_plugins.json", "known_marketplaces.json"];
const STRIP = new Set(["sudo", "env", "command", "time", "nice", "nohup", "doas", "exec", "builtin", "if", "then", "else", "elif", "do", "while", "until", "!", "{", "}"]);
// 자기 출력 파일을 쓰는 명령(sort -o·uniq 둘째 인자·yq -i·tree -o)은 넣지 않는다.
const READ = new Set([
  "cat", "less", "more", "head", "tail", "ls", "stat", "file", "wc", "grep", "egrep", "fgrep", "rg", "ag", "jq",
  "sha256sum", "sha1sum", "sha512sum", "md5sum", "shasum", "b2sum", "cksum", "diff", "cmp", "test", "[", "echo", "printf",
  "du", "readlink", "realpath", "basename", "dirname", "od", "hexdump", "strings", "nl", "tac", "sort",
  "cut", "column", "true", "false", "mkdir", "[[", "Get-Content", "Get-ChildItem", "Get-FileHash", "Test-Path", "type", "dir",
]);
/** 읽기 명령이라도 출력 파일 옵션이 있으면 쓰기다(git diff --output·diff --output). */
const OUTPUT_OPT = /^(-o|--output)(=|$)|^-o\S|^--output-/;
/** 자유 텍스트 옵션 값(커밋 메시지·PR 본문·테스트 이름)은 경로가 아니다. */
const TEXT_OPTS = { git: ["-m", "-am", "-sm", "--message", "--grep"], gh: ["-t", "--title", "-b", "--body"], glab: ["-t", "--title", "-d", "--description"],
  npx: ["-t", "--testNamePattern"], npm: ["-t", "--testNamePattern"], pnpm: ["-t", "--testNamePattern"], yarn: ["-t", "--testNamePattern"],
  vitest: ["-t", "--testNamePattern"], jest: ["-t", "--testNamePattern"], pytest: ["-k"] };
const COPY_DEST = new Set(["cp", "rsync", "install", "scp", "ln", "Copy-Item"]);
const RUNTIME = /^(node|bun|deno)(\.exe)?$/;

function firstCommand(seg) {
  let i = 0;
  while (i < seg.length && (STRIP.has(seg[i]) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(seg[i]) || (i > 0 && STRIP.has(seg[i - 1]) && seg[i].startsWith("-")))) i++;
  if (seg[i] === "xargs") { i++; while (i < seg.length && seg[i].startsWith("-")) i++; }
  return i;
}

function readOnly(cmd, args) {
  if (args.some((a) => OUTPUT_OPT.test(a))) return false;
  if (READ.has(cmd)) return true;
  if (cmd === "find") return !args.some((a) => /^-(delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)$/.test(a));
  if (cmd === "git") {
    let k = 0;
    while (k < args.length && args[k].startsWith("-")) k += ["-C", "-c", "--git-dir", "--work-tree"].includes(args[k]) ? 2 : 1;
    return ["status", "diff", "log", "show", "ls-files", "blame", "grep", "rev-parse", "add", "check-ignore"].includes(args[k]);
  }
  if (cmd === "sed") return !args.some((a) => /^-[a-zA-Z]*i|^--in-place/.test(a) || /(^|[;}\s/])w\s|^w\s/.test(a));
  if (cmd === "awk" || cmd === "gawk") return !args.some((a) => />|\|\s*"|system\s*\(|getline/.test(a));
  if (/^python3?$/.test(cmd)) return args[0] === "-m" && args[1] === "json.tool" && args.slice(2).filter((a) => !a.startsWith("-")).length <= 1;
  if (cmd === "tar") return args.some((a) => a === "--list" || /^-?[a-zA-Z]*t[a-zA-Z]*$/.test(a)) && !args.some((a) => /^-?[a-zA-Z]*[xcru][a-zA-Z]*$/.test(a) && !a.startsWith("--"));
  if (cmd === "unzip") return args.some((a) => /^-[lvt]+$/.test(a));
  return false;
}

/** cli.mjs 호출: 읽기 하위 명령만 허용. 반환: "read" | "deny" | null(cli 아님). */
function cliUse(seg, start) {
  const i = seg.findIndex((x, k) => k >= start && /cli\.mjs$/.test(x));
  const runs = RUNTIME.test(path.basename(seg[start] ?? ""));
  if (i < 0 && !runs) return null;
  const pos = seg.slice(i < 0 ? start + 1 : i + 1).filter((x) => !x.startsWith("-"));
  if (pos.some((x) => /^\s*(authz\s+init|parity\s+sign)\s*$/i.test(x))) return "deny";
  const after = (a, b) => { const k = pos.indexOf(a); return k >= 0 && pos.indexOf(b, k + 1) > 0; };
  if (after("authz", "init") || after("parity", "sign")) return "deny";
  if (i < 0) return null;
  const [p0, p1] = pos;
  // xargs 가 인자를 채우면 하위 명령을 알 수 없다.
  if (p0 === undefined && seg.slice(0, start).includes("xargs")) return "deny";
  if (p0 === "authz" && p1 !== "check") return "deny";
  if (p0 === "parity" && p1 !== "verdict") return "deny";
  return "read";
}

/**
 * 셸 명령이 보호 위치를 바꾸는지. 반환: 이유 문자열 또는 null.
 * @param {string} command
 * @param {Ctx} ctx
 */
export function commandViolation(command, ctx) {
  const raw = String(command ?? "");
  const flat = raw.replace(/\s+/g, " ");
  if (/\bplugins?\b[^;&|]*\b(disable|uninstall|remove|rm)\b/i.test(flat) && /nereus-rea\b|\bmarketplace\b[^;&|]*\bnereus\b/i.test(flat)) return "nereus-rea 를 끄는 것은 사람만 한다.";
  if (/\bmcp\s+add\b/i.test(flat) && /rea-agents|\brea\b/i.test(flat)) return "rea MCP 서버 등록은 사람만 한다(공식 플러그인 rea@rea 를 쓴다).";
  // 따옴표 안의 $(…)·백틱도 실행된다.
  if ((ctx.depth ?? 0) < 3) {
    // 파일에 쓰는 cat·tee heredoc 본문(커밋 메시지·문서)의 백틱은 실행되지 않는다.
    for (const m of stripHeredocs(raw).matchAll(/\$\(([^()]*)\)|`([^`]*)`/g)) {
      const r = commandViolation(m[1] ?? m[2], { ...ctx, depth: (ctx.depth ?? 0) + 1 });
      if (r) return r;
    }
  }

  const segs = shellSegments(raw, { posix: ctx.posix !== false });
  // xargs 가 쓰기 명령에 인자를 채우면, 앞 조각(echo·cat 등)이 내는 경로도 쓰기 대상이다.
  const xargsWrite = segs.some((seg) => {
    const k = seg.indexOf("xargs");
    if (k < 0) return false;
    const start = firstCommand(seg);
    return !readOnly(path.basename(seg[start] ?? ""), seg.slice(start + 1));
  });

  let dir = ctx.cwd;
  for (const seg of segs) {
    if (["cd", "pushd", "Set-Location"].includes(seg[0])) {
      const to = seg.slice(1).find((a) => a !== "--" && !/^-[A-Za-z]$/.test(a));
      if (to) dir = path.resolve(dir, expand(to, ctx));
      continue;
    }
    if (["for", "select", "case", "fi", "done", "esac"].includes(seg[0])) continue; // 목록·닫는 말
    const start = firstCommand(seg);
    const cmd = path.basename(seg[start] ?? "");
    const cli = cliUse(seg, start);
    if (cli === "deny") return WHY.cli;

    const words = [];
    const textSkip = TEXT_OPTS[cmd] ?? [];
    for (let k = start; k < seg.length; k++) {
      const t = seg[k];
      if (/^\d*<</.test(t) || t === "<") { if (t === "<<" || t === "<") k++; continue; }
      if (textSkip.includes(t)) { k++; continue; }
      // 제외 옵션의 값은 대상이 아니다: --exclude=.nereus · rsync --exclude .claude · zip -x '.claude/*'
      if (t.startsWith("--exclude=") || t.startsWith("--exclude-from=")) continue;
      if (t === "--exclude" || t === "--exclude-from" || (t === "-x" && cmd === "zip")) { k++; continue; }
      if (textSkip.some((o) => o.startsWith("--") && t.startsWith(`${o}=`))) continue;
      // 리다이렉트: 붙여 쓴 것(x>파일·2>/dev/null>파일)도 나눈다.
      if (t.includes(">")) {
        const parts = t.split(/(?:\d*|&)>>?/);
        const head = parts.shift();
        if (head) words.push(head);
        const targets = parts.filter(Boolean);
        if (!targets.length && seg[k + 1] !== undefined) targets.push(seg[++k]);
        for (const target of targets) {
          if (/^&\d|^\/dev\/(null|stdout|stderr)$/.test(target)) continue;
          const loc = hit(target, dir, ctx);
          if (loc) return WHY[loc.why];
        }
        continue;
      }
      words.push(t);
    }
    const args = words.slice(1);
    if (cli === "read" || readOnly(cmd, args)) {
      if (!xargsWrite) continue;
      for (const w of args) { const loc = hit(w, dir, ctx); if (loc) return WHY[loc.why]; }
      continue;
    }

    if (COPY_DEST.has(cmd)) {
      const pos = args.filter((a) => !a.startsWith("-"));
      const dest = pos.at(-1);
      const d = dest ? hit(dest, dir, ctx) : null;
      if (d) return WHY[d.why];
      for (const s2 of pos.slice(0, -1)) { const loc = hit(s2, dir, ctx); if (loc?.kind === "dir") return WHY[loc.why]; }
      continue;
    }
    for (const w of words) { const loc = hit(w, dir, ctx); if (loc) return WHY[loc.why]; }
  }
  return null;
}

/** 본문으로 보는 키 — 문서 내용의 경로 언급은 쓰기 대상이 아니다. */
const TEXT_KEYS = /^(content|text|body|message|description|new_string|old_string|newText|oldText|data|prompt|query|comment|title|notes?|summary)$/i;

/** 다른 MCP 서버 도구의 입력에 보호 위치가 있는지(깊이 훑음). 본문 키·여러 줄 값은 건너뛴다. */
export function inputViolation(input, ctx) {
  const stack = [[null, input]];
  while (stack.length) {
    const [key, node] = stack.pop();
    if (typeof node === "string") {
      if ((key && TEXT_KEYS.test(key)) || node.includes("\n")) continue;
      const loc = hit(node, ctx.cwd, ctx);
      if (loc) return WHY[loc.why];
      continue;
    }
    if (Array.isArray(node)) { for (const v of node) stack.push([key, v]); continue; }
    if (node && typeof node === "object") for (const [k, v] of Object.entries(node)) stack.push([k, v]);
  }
  return null;
}
