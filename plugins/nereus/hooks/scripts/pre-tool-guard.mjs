// PreToolUse(Bash|PowerShell|Edit|Write|MultiEdit): 규칙(regex)에 걸리는 명령·편집을 차단하고 규칙 문구를 되돌린다. fail-open.
// 규칙: 플러그인 기본(rules.default.json) + 사용자(~/.config/nereus/rules.json) + 프로젝트(.nereus/rules.json). 같은 id는 뒤가 덮어씀. enabled:false 로 끈다.
// git commit 이면 스테이징 내용도 검사한다(시크릿, .env, console.log).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readStdinJson, note } from "./lib/io.mjs";
import { userConfigDir, projectStateDir } from "./lib/paths.mjs";
import { run } from "./lib/exec.mjs";
import { parseDiff } from "./lib/integrity.mjs";
import { globToRegExp } from "./tdd-guard.mjs";
import { loadConfig } from "./lib/config.mjs";
import { tddVerdict, findTestFor, OVERRIDE_FILE } from "./lib/tdd-gate.mjs";
import { documentConflict } from "./lib/session-documents.mjs";
import { normalizeToolEvent, SHELL_TOOLS } from "./lib/harness.mjs";
import { detectTestRunner, stackFileRules } from "./lib/stack.mjs";
import { evidenceStatus } from "./lib/evidence.mjs";
import { loadExtensions } from "./lib/extensions.mjs";
import { videoGateVerdict, effectiveCwd, VIDEO_GATE_DEFAULTS } from "./lib/video-gate.mjs";
import { budgetVerdict } from "./lib/budget.mjs";
import { deletesRoot } from "./lib/ps-delete.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_RULES = JSON.parse(fs.readFileSync(path.join(HERE, "..", "rules.default.json"), "utf8"));

function readRules(file) { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return []; } }

/** 병합된 전체 규칙(비활성 포함). 비활성 여부는 쓰는 쪽에서 판단한다. */
function loadRules(cwd) {
  const merged = new Map();
  for (const r of [...DEFAULT_RULES, ...readRules(path.join(userConfigDir(), "rules.json")), ...readRules(path.join(projectStateDir(cwd), "rules.json"))]) merged.set(r.id, r);
  return [...merged.values()];
}

// 정규식으로 표현하기 어려운 규칙은 pattern 대신 check 이름으로 판정 함수를 고른다.
const CHECKS = { "ps-root-delete": deletesRoot };

function ruleMatches(r, target) {
  if (r.check) return CHECKS[r.check]?.(target) ?? false;
  if (typeof r.pattern !== "string") return false;
  try { return new RegExp(r.pattern).test(target); } catch { return false; } // 잘못된 규칙은 무시(fail-open)
}

const isEnabled = (r) => r.enabled !== false;

const SECRET_RE = /AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}/;
const SOURCE_RE = /\.(ts|tsx|js|jsx|mjs|cjs|dart|java|kt|py|go|rs)$/;
const TEST_RE = /(\.test|\.spec|_test|Test)\.[a-z]+$|(^|\/)(test|tests|__tests__)\//;
const DEBUG_RE = /\bconsole\.log\(|\bprint\(\s*["']DEBUG|\bdebugPrint\(/;

// 안전 문제(secret, env_file)만 차단한다. 스타일 문제(debug_log)는 경고에 그친다.
// 벤더 코드나 템플릿을 처음 커밋할 때 로그 수백 건으로 커밋이 막히는 것은 도움이 아니라 방해다.
export const COMMIT_DEFAULTS = { block: ["secret", "env_file"], warn: ["debug_log"], exclude: [], maxReport: 8 };

export function checkCommitQuality({ files, diff }) {
  const out = [];
  for (const f of files) if (/(^|\/)\.env(\..*)?$/.test(f)) out.push({ category: "env_file", file: f, detail: f });
  for (const f of parseDiff(diff)) {
    const isSource = SOURCE_RE.test(f.file) && !TEST_RE.test(f.file);
    for (const line of f.added) {
      if (SECRET_RE.test(line)) out.push({ category: "secret", file: f.file, detail: line.trim().slice(0, 60) });
      if (isSource && DEBUG_RE.test(line)) out.push({ category: "debug_log", file: f.file, detail: line.trim().slice(0, 80) });
    }
  }
  return out;
}

/** 설정에 따라 차단할 것과 경고만 할 것으로 나눈다. exclude(glob) 에 걸린 파일은 제외한다. */
export function partitionQuality(findings, cfg = COMMIT_DEFAULTS) {
  const globs = (cfg.exclude ?? []).map(globToRegExp);
  const kept = findings.filter((f) => !globs.some((re) => re.test(f.file ?? "")));
  return {
    blocking: kept.filter((f) => (cfg.block ?? []).includes(f.category)),
    warnings: kept.filter((f) => (cfg.warn ?? []).includes(f.category)),
  };
}

export function summarize(findings, max = COMMIT_DEFAULTS.maxReport) {
  const shown = findings.slice(0, max).map((f) => `${f.category}(${f.file ?? ""}${f.detail && f.detail !== f.file ? `: ${f.detail}` : ""})`);
  const rest = findings.length - shown.length;
  return shown.join(", ") + (rest > 0 ? ` 외 ${rest}건` : "");
}

function defaultStaged(cwd) {
  const files = run("git", ["diff", "--cached", "--name-only"], { cwd }).stdout.split("\n").filter(Boolean);
  const diff = run("git", ["diff", "--cached"], { cwd }).stdout;
  return { files, diff };
}

// TDD 강제에 필요한 사실을 모은다. 순수 판정은 tdd-gate.mjs 가 한다.
function defaultTddInputs(cwd, rel) {
  const tdd = loadConfig({ cwd }).tdd ?? {};
  // 확장 스택이 준 파일 인식 규칙. 이게 없으면 .luau/.cs 가 "소스가 아님"으로 빠져 게이트가 무효가 된다.
  const stacks = loadExtensions().stacks;
  const fileRules = stackFileRules(stacks, { cwd });
  const files = run("git", ["ls-files"], { cwd }).stdout.split("\n").filter(Boolean);
  let override = null;
  try { override = fs.readFileSync(path.join(cwd, OVERRIDE_FILE), "utf8").trim() || "사유 없음"; } catch { /* 없으면 null */ }
  return {
    enforce: tdd.enforce ?? "warn",
    runner: detectTestRunner(cwd, undefined, { extraStacks: stacks }),
    exclude: tdd.exclude ?? [],
    allowRefactor: tdd.allowRefactor !== false,
    evidence: evidenceStatus(cwd),
    hasTest: Boolean(findTestFor(rel, files, fileRules)),
    fileRules,
    override,
  };
}

const dropOverride = (cwd) => { try { fs.unlinkSync(path.join(cwd, OVERRIDE_FILE)); } catch { /* 이미 없음 */ } };

function tddCheck(input, cwd, deps = {}) {
  const fp = normalizeToolEvent(input).files[0];
  if (!fp) return null;
  const rel = (path.isAbsolute(fp) ? path.relative(cwd, fp) : fp).replace(/\\/g, "/");
  const v = tddVerdict({ rel, ...(deps.tdd ?? defaultTddInputs)(cwd, rel) });
  if (v.consumeOverride) (deps.dropOverride ?? dropOverride)(cwd);
  if (v.allow) return null;
  return { decision: "block", reason: v.reason };
}

// ── 영상 게이트 기본 의존성. 판정은 lib/video-gate.mjs 가 한다 ─────────────────
const VG_OVERRIDE = path.join(".nereus", "video-gate-override");
const BUDGET_FILE = path.join(".nereus", "budget.json");
function isOpenMontageDir(dir) {
  for (let d = dir; ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, "AGENT_GUIDE.md")) && fs.existsSync(path.join(d, "pipeline_defs"))) return true;
    if (path.dirname(d) === d) return false;
  }
}
// 예산 파일은 작업 디렉터리에서 위로 올라가며 가장 가까운 것을 쓴다(OpenMontage 하위 폴더에서 돌려도 프로젝트 예산을 본다).
function findBudget(dir) {
  for (let d = dir; ; d = path.dirname(d)) {
    try { return JSON.parse(fs.readFileSync(path.join(d, BUDGET_FILE), "utf8")); } catch { /* 위로 */ }
    if (path.dirname(d) === d) return null;
  }
}
const defaultVideoGate = (cwd) => ({
  readFile: (p) => fs.readFileSync(p, "utf8"),
  isOpenMontage: isOpenMontageDir,
  readOverride: (dir) => { try { return fs.readFileSync(path.join(dir, VG_OVERRIDE), "utf8").trim() || "사유 없음"; } catch { return null; } },
  dropOverride: (dir) => { try { fs.unlinkSync(path.join(dir, VG_OVERRIDE)); } catch { /* 이미 없음 */ } },
  readBudget: findBudget,
  config: () => ({ ...VIDEO_GATE_DEFAULTS, ...(loadConfig({ cwd }).videoGate ?? {}) }),
});

// 유료 생성 MCP 도구: 공급자 이름 + 생성 동사. 목록·조회 도구는 제외.
const MCP_PAID_RE = /^mcp__.*(higgsfield|muapi|fal|kling|seedance|replicate|runway|luma).*(generat|creat|submit|video|image|i2v|t2v|render)/i;
const MCP_READ_RE = /(list|get|status|models|balance|search|describe|info)/i;

function videoGateCheck(input, cwd, deps) {
  const vg = { ...defaultVideoGate(cwd), ...(deps.videoGate ?? {}) };
  const tool = input.tool_name ?? "";
  let command = input.tool_input?.command ?? "";
  if (tool.startsWith("mcp__")) {
    if (!MCP_PAID_RE.test(tool) || MCP_READ_RE.test(tool.split("__").pop())) return null;
    command = "curl https://api.muapi.ai/mcp-single-call"; // 단발 호출로 취급한다
  } else if (tool !== "Bash") return null;
  const dir = effectiveCwd(command, cwd);
  const cfg = vg.config();
  const v = videoGateVerdict({ command, cwd, readFile: vg.readFile, isOpenMontage: tool.startsWith("mcp__") ? () => false : vg.isOpenMontage,
    override: vg.readOverride(dir), config: cfg });
  if (v.consumeOverride) vg.dropOverride(dir);
  if (v.warning) (deps.note ?? note)(v.warning);
  if (!v.allow) return { decision: "block", reason: v.reason };
  if (!v.paid || cfg.enforce === "off") return null;
  const b = budgetVerdict({ budget: vg.readBudget(dir), batch: v.batch, freshMinutes: cfg.freshMinutes });
  if (b.allow) return null;
  const reason = b.reason.replace("${NEREUS}", path.join(HERE, "..", ".."));
  if (cfg.enforce === "warn") { (deps.note ?? note)(reason); return null; }
  return { decision: "block", reason };
}

export function handle(input, deps = {}) {
  if (String(input.tool_name ?? "").startsWith("mcp__")) return videoGateCheck(input, input.cwd || process.cwd(), deps);
  const ev = normalizeToolEvent(input); // Claude·Codex·OpenCode(브릿지) 입력을 하나로. 아래는 정규형만 본다.
  const cwd = ev.cwd;
  const tool = ev.tool;
  const target = ev.kind === "exec" ? ev.command ?? "" : ev.files[0] ?? "";
  if (!target) return null;
  if (ev.kind === "edit") {
    const owner = process.env.NEREUS_LOOP ? process.env.NEREUS_LOOP_WORK_OWNER : null;
    const conflict = documentConflict(cwd, input.session_id, ev.files, owner);
    if (conflict) return { decision: "block", reason: `[nereus:session-work] ${conflict}` };
  }
  // PowerShell 에는 Bash 규칙도 적용한다. 기존 사용자 규칙이 tools:["Bash"] 로 쓰여 있다.
  const isShell = SHELL_TOOLS.has(tool);
  const scopes = isShell ? [tool, "Bash"] : [tool];
  const rules = (deps.rules ?? (() => loadRules(cwd)))();
  for (const r of rules) {
    if (!isEnabled(r)) continue;
    if (r.tools && !r.tools.some((t) => scopes.includes(t))) continue;
    if (ruleMatches(r, target)) return { decision: "block", reason: `[nereus:${r.id}] ${r.message}` };
  }
  if (isShell) {
    const g = videoGateCheck({ ...input, tool_name: "Bash", tool_input: { command: target } }, cwd, deps);
    if (g) return g;
  }
  if (["Edit", "Write", "MultiEdit"].includes(tool)) {
    const t = tddCheck(input, cwd, deps);
    if (t) return t;
  }
  if (isShell && /\bgit\s+commit\b/.test(target)) {
    // rules.json 에 {"id":"commit-quality","enabled":false} 를 넣으면 통째로 끌 수 있다
    if (rules.some((r) => r.id === "commit-quality" && !isEnabled(r))) return null;
    const cfg = { ...COMMIT_DEFAULTS, ...((deps.config ?? (() => loadConfig({ cwd })))().commitQuality ?? {}) };
    const staged = (deps.staged ?? (() => defaultStaged(cwd)))();
    const { blocking, warnings } = partitionQuality(checkCommitQuality(staged), cfg);
    if (warnings.length) (deps.note ?? note)(`커밋 품질 경고 ${warnings.length}건: ${summarize(warnings, cfg.maxReport)}`);
    if (blocking.length) return { decision: "block", reason: `[nereus:commit-quality] 스테이징에 안전 문제 ${blocking.length}건: ${summarize(blocking, cfg.maxReport)}. 제거하거나 unstage 한 뒤 다시 커밋하세요. 이 검사를 끄려면 .nereus/rules.json 에 {"id":"commit-quality","enabled":false} 를 넣으세요.` };
  }
  return null;
}

if (process.argv[1] && /pre-tool-guard\.mjs$/.test(process.argv[1])) {
  const r = handle(readStdinJson());
  if (r) { process.stderr.write(r.reason + "\n"); process.exit(2); }
}
