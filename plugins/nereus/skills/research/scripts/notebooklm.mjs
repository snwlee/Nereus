// 조사 끝의 옵트인 단계 — 조사 출처를 NotebookLM(현 Gemini Notebook) 노트북에 넣고, 원하면 오디오 개요를 받는다.
// 도구: notebooklm-py (teng-lin, MIT, PyPI `notebooklm-py`, 명령 `notebooklm`). **비공식 API** 라 구글이 바꾸면 깨진다.
// 사용: node notebooklm.mjs push --title <제목> --source <URL|파일>... [--audio <저장경로.m4a>]
//       node notebooklm.mjs status          → 설치·로그인 여부만 확인
// 종료 코드: 0 = 노트북에 출처가 들어갔거나 건너뜀(skipped) · 1 = 시도했으나 실패. **어느 쪽이든 리서치 보고서 작성은 계속한다.**
//
// 보안: 쿠키·토큰은 CLI 가 ~/.notebooklm/profiles/<이름>/storage_state.json(0600)에 둔다. 우리는 그 파일을 읽지도 않고,
// 명령 출력에서 SID=…·ya29.… 꼴 값을 redact() 로 가린 뒤에만 사유로 낸다.
import fs from "node:fs";
import path from "node:path";
import { which, run as execRun } from "../../../hooks/scripts/lib/exec.mjs";

export const INSTALL = 'uv tool install "notebooklm-py[browser]"';
export const LOGIN = "notebooklm login   # 브라우저가 열리면 Google 계정으로 로그인";
// 무료(Standard) 한도 — 출처: notebooklm-py docs/quota-limits.md(구글 지원 문서 기준, 2026-07-09 캡처). 유료 등급은 더 크다.
export const FREE_LIMITS = Object.freeze({ notebooks: 100, sourcesPerNotebook: 50, chatsPerDay: 50, audioPerDay: 3, deepResearchPerMonth: 10 });
const SOURCE_TIMEOUT_MS = 90_000;
const AUDIO_TIMEOUT_MS = 600_000;
const AUDIO_EXT = /\.(m4a|mp3|wav)$/i;
const PRIVATE_NAME = /(^|\.)(localhost|local|internal|lan|home|corp|intranet)\.?$/i;
const FILE_EXT = /\.(pdf|txt|md|markdown|docx?|pptx|rtf|odt|csv|tsv|epub|mp3|m4a|wav|png|jpe?g)$/i;
const TOTAL_BUDGET_MS = 300_000; // 소스 추가 전체 시간 예산 — 넘으면 남은 출처는 failed 로 보고하고 멈춘다

/** 사설·루프백·링크로컬·CGNAT·ULA·IPv4-mapped·단일 라벨 호스트면 true. */
export function isPrivateHost(rawHost) {
  const h = String(rawHost).replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
  if (!h.includes(".") && !h.includes(":")) return true; // 단일 라벨(intranet)
  if (PRIVATE_NAME.test(h)) return true;
  const v4 = (h.startsWith("::ffff:") ? h.slice(7) : h).match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [x, y] = [Number(v4[1]), Number(v4[2])];
    return x === 0 || x === 10 || x === 127 || (x === 100 && y >= 64 && y <= 127) || (x === 169 && y === 254)
      || (x === 172 && y >= 16 && y <= 31) || (x === 192 && y === 168) || x >= 224;
  }
  if (h.includes(":")) {
    if (/^::ffff:[0-9a-f]{1,4}:[0-9a-f]{1,4}$/.test(h)) return true; // WHATWG 가 정규화한 IPv4-mapped
    if (/^::[0-9a-f]{1,4}:[0-9a-f]{1,4}$/.test(h) || /^64:ff9b:/.test(h) || /^2002:/.test(h)) return true; // IPv4-compatible·NAT64·6to4
    return h === "::" || h === "::1" || /^f[cd]/.test(h) || /^fe[89ab]/.test(h);
  }
  return false;
}

/** 사유 문자열에서 쿠키·토큰 값을 가린다. */
export function redact(text) {
  return String(text ?? "")
    .replace(/\b(__Secure-[\w-]+|SID|HSID|SSID|APISID|SAPISID|SIDCC|PSID\w*|PSIDTS|PSIDCC)=[^\s;,"']+/g, "$1=[redacted]")
    .replace(/\bya29\.[\w.-]+/g, "[redacted-token]")
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, "[redacted]");
}

const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
const lastLine = (t) => String(t ?? "").trim().split(/\r?\n/).filter(Boolean).pop() ?? "";
/** 실패 사유 한 줄. --json 오류면 code·message 를, 아니면 stderr 마지막 줄을 쓴다. 항상 redact. */
const reasonOf = (r) => {
  const j = parse(r?.stdout);
  const fromJson = j?.details?.error ?? j?.error?.message ?? j?.message ?? j?.error ?? null;
  const code = j?.code ?? j?.error?.code ?? "";
  const text = [code, typeof fromJson === "string" ? fromJson : ""].filter(Boolean).join(": ")
    || lastLine(r?.stderr) || lastLine(r?.stdout) || `종료 코드 ${r?.status}`;
  return redact(text).slice(0, 200);
};

/** 노트북에 넣을 출처를 거른다 — http(s) 공개 URL 과 실제 있는 파일만. 한도 안으로 자른다. */
const SECRET_PATH = /(^|[\\/])(\.[^\\/.][^\\/]*|storage_state\.json|master_token\.json|id_[a-z0-9]+|[^\\/]*\.(pem|key|p12))([\\/]|$)/i;
const stripQuery = (u) => String(u).replace(/[?#].*$/, "");
const SECRET_KEY = /(^|[_-])(token|key|apikey|sig|signature|auth|authorization|secret|password|passwd|jwt|session|sessionid|code|credential|x-amz-[a-z-]+|x-goog-[a-z-]+)$/i;
const SECRET_CAMEL = /(token|secret|signature|credential|apikey|accesskey|password|passwd|jwt)$/i; // accessToken·idToken·accessKey 같은 camelCase
/** 쿼리·프래그먼트의 파라미터 이름(디코딩 후)에 비밀 꼴이 있으면 true. */
function hasSecretParam(u) {
  const names = [...new URLSearchParams(u.search).keys(), ...new URLSearchParams(u.hash.replace(/^#/, "")).keys()];
  return names.some((n) => SECRET_KEY.test(n) || SECRET_CAMEL.test(n));
}
const shown = (s) => {
  if (!/^https?:\/\//i.test(s)) return redact(s);
  try { const u = new URL(s); return `${u.origin}${u.pathname === "/" ? "" : u.pathname}`; } catch { return stripQuery(s); }
};

/** 프로젝트 루트 안의 실제 파일인가(심볼릭 링크는 실경로로 풀어 판정, 비밀 경로 재검사). */
export function inProjectRoot(p, root = process.cwd()) {
  try {
    const real = fs.realpathSync(p);
    const base = fs.realpathSync(root);
    return (real === base || real.startsWith(base + path.sep)) && !SECRET_PATH.test(real.slice(base.length));
  } catch { return false; }
}

export function planSources(sources, exists = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }, inRoot = () => true) {
  const accepted = [];
  const rejected = [];
  const seen = new Set();
  for (const raw of sources ?? []) {
    const s = String(raw ?? "").trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    if (/^https?:\/\//i.test(s)) {
      let host = "";
      try { host = new URL(s).hostname; } catch { rejected.push({ source: stripQuery(redact(s)), reason: "URL 형식 오류" }); continue; }
      const u = new URL(s);
      if (u.username || u.password) { rejected.push({ source: shown(s), reason: "URL 에 자격증명이 들어 있다" }); continue; }
      if (hasSecretParam(u)) { rejected.push({ source: shown(s), reason: "URL 쿼리·프래그먼트에 토큰·서명이 들어 있다 — 공개 URL 만 넣는다" }); continue; }
      if (isPrivateHost(host)) { rejected.push({ source: shown(s), reason: "내부 주소는 넣지 않는다" }); continue; }
    } else if (SECRET_PATH.test(s)) {
      rejected.push({ source: redact(s), reason: "점파일·키·로그인 저장소 경로는 업로드하지 않는다" });
      continue;
    } else if (s.startsWith("-") || !FILE_EXT.test(s) || !exists(s) || !inRoot(s)) {
      // CLI 는 존재하지 않는 경로를 텍스트 소스로 넣어 버린다 — 오타가 소스가 되지 않게 여기서 막는다.
      rejected.push({ source: redact(s), reason: "URL 도, 프로젝트 안의 문서·오디오·이미지 일반 파일도 아니다" });
      continue;
    }
    if (accepted.length >= FREE_LIMITS.sourcesPerNotebook) { rejected.push({ source: shown(s), reason: `무료 한도(노트북당 ${FREE_LIMITS.sourcesPerNotebook}소스) 초과` }); continue; }
    accepted.push(s);
  }
  return { accepted, rejected };
}

/** CLI 에 넘길 환경 — API 키 등 무관한 비밀을 싣지 않는다. */
function minimalEnv() {
  const keep = new Set(["PATH", "PATHEXT", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "SYSTEMROOT", "WINDIR", "COMSPEC", "TEMP", "TMP", "TMPDIR", "LANG", "LC_ALL",
    "XDG_CONFIG_HOME", "HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY", "NO_PROXY", "SSL_CERT_FILE", "SSL_CERT_DIR", "REQUESTS_CA_BUNDLE", "CURL_CA_BUNDLE"]);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => keep.has(k.toUpperCase()) || k.toUpperCase().startsWith("NOTEBOOKLM_")));
  return { ...env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" };
}

function writeResult(r) {
  // 호출자가 시간 제한으로 먼저 끊겨도 결과를 읽을 수 있게 파일에도 남긴다(노트북 id 포함).
  try { fs.mkdirSync(".nereus/research", { recursive: true }); fs.writeFileSync(".nereus/research/notebooklm-last.json", JSON.stringify(r, null, 2) + "\n"); } catch { /* 표준 출력이 본 결과 */ }
}

const DEFAULT_DEPS = {
  available: () => !!which("notebooklm"),
  exists: (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } },
  checkpoint: (r) => writeResult(r),
  inRoot: (p) => inProjectRoot(p),
  // outFile 자리에 무엇이든(끊긴 심볼릭 링크 포함) 있으면 막고, 상위 디렉터리가 링크로 프로젝트 밖을 가리켜도 막는다.
  pathTaken: (p) => {
    try { fs.lstatSync(p); return true; } catch { /* 없음 */ }
    try {
      const dir = path.dirname(path.resolve(p));
      let probe = dir;
      while (!fs.existsSync(probe)) probe = path.dirname(probe);
      const base = fs.realpathSync(process.cwd());
      const real = fs.realpathSync(probe);
      return !(real === base || real.startsWith(base + path.sep));
    } catch { return true; }
  },
  run: (bin, args, timeoutMs) => execRun(bin, args, { timeoutMs, env: minimalEnv() }),
};

const BROKEN = "비공식 API 가 바뀌었거나 일시 장애일 수 있다 — 리서치는 계속한다";

/** 설치·로그인 확인. 통과하면 null, 아니면 건너뛴 결과. */
function preflight(deps) {
  if (!deps.available()) return { ok: false, skipped: true, reason: "notebooklm CLI 미설치", fix: INSTALL };
  const a = deps.run("notebooklm", ["auth", "check", "--json"], 60_000);
  if (!a?.ok) return { ok: false, skipped: true, reason: `로그인 없음 또는 세션 만료(${reasonOf(a)})`, fix: LOGIN };
  return null;
}

/** 오디오 개요 생성 → 내려받기. 실패해도 예외 없이 {ok:false, reason}. */
function makeAudio(id, outFile, deps) {
  if (!AUDIO_EXT.test(outFile) || outFile.startsWith("-") || path.isAbsolute(outFile) || path.normalize(outFile).startsWith("..")) {
    return { ok: false, reason: "오디오 저장 경로는 프로젝트 안의 .m4a/.mp3/.wav 상대 경로여야 한다" };
  }
  if (deps.pathTaken ? deps.pathTaken(outFile) : false) return { ok: false, reason: `이미 있거나 링크인 경로는 쓰지 않는다: ${outFile}` };
  if (deps.exists(outFile)) return { ok: false, reason: `이미 있는 파일은 덮어쓰지 않는다: ${outFile}` };
  const g = deps.run("notebooklm", ["generate", "audio", "-n", id, "--wait", "--json"], AUDIO_TIMEOUT_MS);
  if (!g?.ok) return { ok: false, reason: `생성 실패 또는 시간 초과: ${reasonOf(g)} (무료 하루 ${FREE_LIMITS.audioPerDay}회). 서버에서 생성이 계속될 수 있다 — 노트북 ${id} 에서 확인` };
  try { fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true }); } catch { /* 다운로드가 이유를 낸다 */ }
  const d = deps.run("notebooklm", ["download", "audio", "-n", id, "--", outFile], 300_000);
  if (!d?.ok) return { ok: false, reason: `다운로드 실패: ${reasonOf(d)}` };
  return { ok: true, file: outFile };
}

/** 노트북을 만들고 출처를 넣는다. 어떤 실패도 던지지 않는다. */
export function pushToNotebook({ title, sources, audio }, deps = DEFAULT_DEPS) {
  try {
    const skip = preflight(deps);
    if (skip) return skip;
    const { accepted, rejected } = planSources(sources, deps.exists, deps.inRoot);
    if (!accepted.length) return { ok: false, skipped: false, reason: "넣을 수 있는 출처가 없다", rejected: rejected.map((r) => ({ ...r, source: shown(r.source) })) };
    const c = deps.run("notebooklm", ["create", "--json", "--", String(title || "Nereus research").slice(0, 100)], 60_000);
    const nb = c?.ok ? parse(c.stdout) : null;
    const id = nb?.notebook?.id ?? nb?.id ?? null;
    if (!id || !/^[\w-]+$/.test(String(id))) return { ok: false, skipped: false, reason: `노트북 생성 실패(${reasonOf(c)}) — ${BROKEN}`, rejected };
    deps.checkpoint?.({ ok: false, skipped: false, notebookId: id, reason: "진행 중 — 노트북은 만들어졌다" });
    const added = [];
    const failed = [];
    const started = Date.now();
    for (const s of accepted) {
      if (Date.now() - started > (deps.budgetMs ?? TOTAL_BUDGET_MS)) { failed.push({ source: shown(s), reason: "전체 시간 예산 초과 — 건너뜀" }); continue; }
      const r = deps.run("notebooklm", ["source", "add", "-n", id, "--json", "--", s], SOURCE_TIMEOUT_MS);
      if (r?.ok) added.push(shown(s)); else failed.push({ source: shown(s), reason: reasonOf(r) });
    }
    const out = { ok: added.length > 0, skipped: false, notebookId: id, added, failed, rejected: rejected.map((r) => ({ ...r, source: shown(r.source) })) };
    if (failed.length && audio?.outFile) out.warning = "일부 출처가 빠진 노트북으로 오디오를 만든다";
    if (audio?.outFile && added.length && Date.now() - started < Math.min(360_000, (deps.budgetMs ?? TOTAL_BUDGET_MS) + 60_000)) out.audio = makeAudio(id, audio.outFile, deps);
    else if (audio?.outFile && added.length) out.audio = { ok: false, reason: "시간 예산이 부족해 오디오를 건너뜀 — 노트북이 만들어졌으니 따로 요청한다" };
    if (!out.ok) out.reason = `출처를 하나도 넣지 못했다 — ${BROKEN}`;
    return out;
  } catch (e) {
    return { ok: false, skipped: false, reason: `예기치 못한 오류(${redact(e?.message).slice(0, 160)}) — ${BROKEN}` };
  }
}

if (process.argv[1] && /notebooklm\.mjs$/.test(process.argv[1])) {
  const [cmd, ...rest] = process.argv.slice(2);
  const multi = (flag) => rest.flatMap((v, i) => (rest[i - 1] === flag && !v.startsWith("--") ? [v] : []));
  const one = (flag) => multi(flag)[0];
  let r;
  try {
    if (cmd === "status") {
      r = preflight(DEFAULT_DEPS) ?? { ok: true, skipped: false, reason: "설치·로그인 확인됨" };
    } else if (cmd === "push") {
      const audio = one("--audio");
      r = pushToNotebook({ title: one("--title"), sources: multi("--source"), audio: audio ? { outFile: audio } : undefined });
    } else {
      process.stderr.write("사용: node notebooklm.mjs status | push --title <제목> --source <URL|파일> [--source ...] [--audio <상대경로.m4a>]\n");
      process.exit(2);
    }
  } catch (e) {
    r = { ok: false, skipped: false, reason: `예기치 못한 오류(${redact(e?.message).slice(0, 160)})` };
  }
  const json = JSON.stringify(r, null, 2) + "\n";
  if (cmd === "push") writeResult(r); // status 가 push 의 체크포인트(노트북 id)를 덮어쓰지 않게 push 만 쓴다
  process.stdout.write(json);
  process.exitCode = r.ok || r.skipped ? 0 : 1; // 건너뜀은 정상 — 호출자는 JSON 의 ok·skipped 로 판단한다
}
