// 디자인 피드백 게이트. "디자인 표면을 만졌으면 impeccable 비평을 받았다"는 증거를 요구한다.
// evidence.mjs 와 같은 모양이지만 무결성 판정을 파일 단위로 한다 — 백엔드 수정이 디자인 비평을 무효화하면 안 되기 때문.
import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { projectStateDir } from "./paths.mjs";
import { globToRegExp } from "../tdd-guard.mjs";

const MAX_ROUNDS = 20; // 파일이 무한히 커지지 않도록 최근 라운드만 남긴다

const STYLESHEET = /\.(css|scss|sass|less|styl|pcss)$/i;
const SURFACE = /\.(html|htm|vue|svelte|astro|tsx|jsx|dart)$/i;
const TOKENS = /(tailwind\.config\.[a-z]+$|(^|\/)(theme|tokens|design-system|palette|typography)[.\-/])/i;
const TEST_FILE = /(^|\/)(test|tests|__tests__|spec)\/|(_test|Test|Tests|\.test|\.spec)\.[a-z]+$/;
const SKIP_DIR = /(^|\/)(node_modules|vendor|dist|build|\.next|coverage|generated)\//;
const DOC_EXT = /\.(md|mdx|txt|rst|adoc)$/i;

// 시각적 결정이 담긴 라인. 로직만 바뀐 컴포넌트 편집을 디자인 작업으로 오탐하지 않기 위한 필터.
const VISUAL_SIGNAL = new RegExp([
  "class(Name)?\\s*=", "style\\s*=", "styled\\.", "css`", "tw`", "@apply", "sx\\s*=",
  "<(div|section|header|footer|main|nav|aside|article|button|h[1-6]|span|ul|li|img|svg|form|input|label|table)\\b",
  ":root", "--[a-z][a-z0-9-]*\\s*:", "@media", "@keyframes", "keyframes",
  "(grid-template|flex-direction|font-size|font-family|line-height|letter-spacing|padding|margin|border-radius|box-shadow|background|opacity|transform|transition|z-index|gap)\\s*:",
  "(TextStyle|BoxDecoration|EdgeInsets|BorderRadius|ThemeData|TextTheme|ColorScheme|Color\\(0x)",
  // 토큰 파일(tailwind.config·theme.ts·palette.ts)은 하이픈 CSS 속성이 아니라 camelCase 키를 쓴다
  "(colors|fontFamily|fontSize|fontWeight|lineHeight|letterSpacing|borderRadius|boxShadow|spacing|screens|zIndex)\\s*:",
  // 색 리터럴 자체. 팔레트 정의는 거의 항상 이것을 담는다
  "#[0-9a-fA-F]{3,8}\\b", "oklch\\(", "rgba?\\(", "hsla?\\(",
].join("|"), "i");

/** diff 를 파싱하되 "새 파일인가"까지 판정한다. 미추적 파일의 가짜 diff(--- 헤더 없음)도 신규로 본다. */
export function parseDesignDiff(text) {
  const files = [];
  let cur = null;
  for (const line of String(text ?? "").split("\n")) {
    const m = line.match(/^diff --git a\/(.+?) b\/(.+)$/);
    if (m) { cur = { file: m[2], added: [], removed: [], created: false, _sawMinus: false }; files.push(cur); continue; }
    if (!cur) continue;
    if (/^new file mode/.test(line)) { cur.created = true; continue; }
    if (line.startsWith("--- ")) { cur._sawMinus = true; if (line.includes("/dev/null")) cur.created = true; continue; }
    if (line.startsWith("+++")) continue;
    if (line.startsWith("+")) cur.added.push(line.slice(1));
    else if (line.startsWith("-")) cur.removed.push(line.slice(1));
  }
  return files.map(({ _sawMinus, ...f }) => ({ ...f, created: f.created || !_sawMinus }));
}

/** diff 에서 디자인 표면 변경만 골라낸다. 스타일시트는 무조건, 컴포넌트는 시각 신호가 있을 때만. */
export function designTouched(diff, { exclude = [] } = {}) {
  const res = exclude.map(globToRegExp);
  const out = [];
  for (const f of parseDesignDiff(diff)) {
    if (TEST_FILE.test(f.file) || SKIP_DIR.test(f.file) || DOC_EXT.test(f.file)) continue;
    if (res.some((re) => re.test(f.file))) continue;
    const visual = f.added.some((l) => VISUAL_SIGNAL.test(l));
    const why = STYLESHEET.test(f.file) ? "stylesheet"
      // 토큰도 시각 신호를 요구한다 — 이름이 theme/tokens/design-system 계열인 실행 스크립트는
      // 토큰 정의 파일이 아니다(design-system.mjs 오탐). 확장자로 추측하지 않고 내용으로 판정한다.
      : TOKENS.test(f.file) && visual ? "design-tokens"
      : SURFACE.test(f.file) && visual ? "visual-markup"
      : null;
    if (why) out.push({ file: f.file, why, created: f.created });
  }
  return out;
}

export function fileHashes(cwd, files, readFile = (p) => fs.readFileSync(p, "utf8")) {
  const out = {};
  for (const f of files) {
    let body = null;
    try { body = readFile(path.join(cwd, f)); } catch { body = null; }
    out[f] = body === null ? "" : createHash("sha256").update(body).digest("hex").slice(0, 16);
  }
  return out;
}

const roundsFile = (cwd) => path.join(projectStateDir(cwd), "design-feedback.json");

function storedRounds(cwd, deps = {}, writing = false) {
  const readFile = deps.readFile ?? ((p) => fs.readFileSync(p, "utf8"));
  try {
    const j = JSON.parse(readFile(roundsFile(cwd)));
    if (!Array.isArray(j.rounds)) throw Error("Invalid design round ledger");
    return j.rounds;
  } catch (error) {
    if (writing && error.code !== "ENOENT" && error.message !== "ENOENT") throw error;
    return [];
  }
}

function digestFile(file) {
  if (!fs.statSync(file).isFile()) throw Error("Expected an evidence file");
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function originalsMatch(cwd, round) {
  if (round.source !== "nereus-scoped") {
    // Records written before report persistence have no original to check.
    return !round.report || digestFile(path.resolve(cwd, round.report.path)).slice(0, 16) === round.report.hash;
  }
  if (!round.report || round.verdict === "PENDING") return false;
  const root = fs.realpathSync(cwd);
  const file = path.resolve(root, round.report.path);
  if (path.dirname(path.dirname(file)) !== path.join(root, ".nereus") || path.basename(file) !== "response.json"
      || !path.basename(path.dirname(file)).startsWith("critique-") || fs.realpathSync(file) !== file) return false;
  const scan = path.join(path.dirname(file), "scan.json");
  if (fs.realpathSync(scan) !== scan || digestFile(scan) !== round.report.scanHash || digestFile(file) !== round.report.hash) return false;
  const inputs = Object.entries(round.report.inputs ?? {});
  return inputs.length > 0 && inputs.every(([name, digest]) => {
    const input = path.resolve(root, name);
    return input.startsWith(root + path.sep) && fs.realpathSync(input) === input && digestFile(input) === digest;
  });
}

export function readRounds(cwd, deps = {}) {
  return storedRounds(cwd, deps).map(round => {
    try {
      if (originalsMatch(cwd, round)) return round;
    } catch { /* Missing originals invalidate that round. */ }
    return { ...round, invalidReport: true };
  });
}

export function recordRound(cwd, { phase, source, verdict, blocking = null, files = {}, notes = "", report, attempt }, deps = {}) {
  const rec = { phase, source, verdict, files, notes, at: deps.now ?? Date.now() };
  if (report) rec.report = report;
  if (attempt) rec.attempt = attempt;
  if (Number.isFinite(blocking)) rec.blocking = Number(blocking);
  const file = roundsFile(cwd);
  const update = () => {
    const history = storedRounds(cwd, deps, true);
    if (attempt && verdict !== "PENDING") {
      const pending = history.findLast(r => r.phase === phase);
      if (pending?.attempt !== attempt || pending.verdict !== "PENDING") throw Error("Review superseded, retry with the current inputs");
      history.splice(history.indexOf(pending), 1);
    }
    return JSON.stringify({ rounds: [...history, rec].slice(-MAX_ROUNDS) }, null, 2);
  };
  if (deps.writeFile) {
    deps.writeFile(file, update());
    return rec;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const lock = file + ".lock";
  const descriptor = fs.openSync(lock, "wx", 0o600);
  const temp = file + "." + randomUUID();
  try {
    fs.writeFileSync(temp, update(), { flag: "wx", mode: 0o600 });
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
    fs.closeSync(descriptor);
    fs.unlinkSync(lock);
  }
  return rec;
}

/**
 * 디자인 게이트. touched 의 각 파일은 현재 해시를 덮는 visual 라운드가 verdict OK 여야 한다.
 * 신규 디자인 파일이 있으면 방향(direction) 라운드도 최소 1건 요구한다.
 */
export function designGate({ touched = [], hashes = {}, created = [], rounds = [], enforce = "block" } = {}) {
  const findings = [];
  if (touched.length) {
    const visual = rounds.filter((r) => r.phase === "visual");
    for (const t of touched) {
      const hash = hashes[t.file] ?? "";
      const covering = [...visual].reverse().find((r) => r.files?.[t.file] === hash);
      if (covering?.invalidReport) {
        findings.push({ category: "design_report_invalid", file: t.file, message: "비평 원본이 없거나 해시가 달라졌습니다" });
        continue;
      }
      if (covering) {
        // 게이트를 막는 것은 **차단 축의 지적**이다(design-feedback.mjs BLOCKING_AXES).
        // 배치·표면 취향은 REVISE 로 기록되되 막지 않는다 - 2026-09-13 에 같은 두 파일이
        // 다섯 라운드를 돌았고 요구가 라운드마다 뒤집혔다. 취향으로는 사람을 못 막는다.
        // blocking 이 없는 옛 라운드는 예전처럼 verdict 로 판정한다.
        const blocked = Number.isFinite(covering.blocking) ? covering.blocking > 0 : covering.verdict !== "OK";
        if (blocked) {
          findings.push({ category: "design_feedback_unaddressed", file: t.file, message: `${covering.source === "nereus-scoped" ? "프로젝트 화면" : "impeccable"} 비평에 차단 지적이 남았고 그 뒤 이 파일이 바뀌지 않았습니다 — ${String(covering.notes || "").slice(0, 200) || "지적 사항 미반영"}` });
        }
        continue;
      }
      const anyRound = visual.some((r) => t.file in (r.files ?? {}));
      findings.push(anyRound
        ? { category: "design_feedback_stale", file: t.file, message: visual.findLast(r => t.file in (r.files ?? {}))?.source === "nereus-scoped"
          ? "비평 이후 파일이 바뀌었습니다 — nereus:design의 visual 단계에서 다시 비평받으세요"
          : "비평 이후 파일이 바뀌었습니다 — impeccable critique 로 다시 비평받고 design-feedback.mjs record visual 로 기록하세요" }
        : { category: "design_feedback_missing", file: t.file, message: `디자인 표면 변경(${t.why})에 impeccable 비평이 없습니다 — impeccable critique 후 design-feedback.mjs record visual` });
    }
    const direction = rounds.findLast(r => r.phase === "direction");
    if (created.length && direction && (direction.invalidReport || direction.verdict === "PENDING" || direction.blocking > 0)) {
      findings.push({ category: "design_direction_invalid", file: created[0], message: "방향 비평 원본 또는 차단 지적을 확인하세요" });
    }
    if (created.length && !direction) {
      findings.push({ category: "design_direction_missing", file: created[0], message: `신규 디자인 파일 ${created.length}건 — 방향을 코드 이전에 비평받은 기록이 없습니다 (impeccable shape 후 design-feedback.mjs record direction)` });
    }
  }
  return { pass: enforce === "block" ? findings.length === 0 : true, findings, enforce };
}
