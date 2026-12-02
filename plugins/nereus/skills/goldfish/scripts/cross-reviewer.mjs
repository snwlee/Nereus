// 교차 모델 리뷰어 러너: goldfish·review 리뷰어를 claude(기본) 외에 codex·agy(Antigravity)로 돌린다.
// 약관 근거(2026-12-03 확인): Antigravity Additional Terms 는 "calling it as a tool or subagent from another harness,
// using the Antigravity CLI in headless mode ... is permitted" 라고 적는다. 단 원시 모델 프록시·자격증명 추출은 금지 —
// 이 러너는 설치된 agy 바이너리를 `agy -p` 로 그대로 부를 뿐 토큰을 만지지 않는다.
// 원칙: 대화 기록 없이 프롬프트(문서·diff 경로)만 넘긴다. 실패하면 claude 로 대체하고 사유를 남긴다.
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { run, which } from "../../../hooks/scripts/lib/exec.mjs";
import { runClaudeReviewer } from "./claude-reviewer.mjs";

export const BACKENDS = Object.freeze(["claude", "codex", "agy"]);
export const CROSS_BACKENDS = Object.freeze(["codex", "agy"]);
export const FALLBACK_EXIT = 3; // 교차 실행처 실패, claude 대체 필요
const TIMEOUT_MS = 300_000;

const SECRET_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{30,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi,
];
const KEYED = /\b((?:api[_-]?key|secret|token|password|passwd)\s*[:=]\s*)["']?[^\s"']{6,}["']?/gi;

/** 프롬프트·로그에서 비밀값처럼 보이는 것을 지운다. */
export function redactSecrets(text) {
  const plain = SECRET_PATTERNS.reduce((acc, re) => acc.replace(re, "[REDACTED]"), String(text ?? ""));
  return plain.replace(KEYED, (_m, key) => `${key}[REDACTED]`);
}

const SECRET_FILE_RE = /(?:^|[\\/])(?:\.env(?:\.[\w.-]+)?|credentials(?:\.json)?|id_(?:rsa|ed25519)|[\w.-]+\.(?:pem|key|p12|keystore))$/i;

/** 프롬프트가 지목한 비밀 파일 경로를 모은다. 있으면 교차 실행처로 보내지 않는다. */
export function secretPaths(prompt) {
  return [...new Set(String(prompt).split(/[\s"'`(),]+/).filter((tok) => SECRET_FILE_RE.test(tok)))];
}

/** 실패 출력을 사유 하나로 읽는다: missing | limit | login | timeout | error. */
export function classifyFailure(result) {
  const text = `${result?.stdout ?? ""}\n${result?.stderr ?? ""}`;
  if (/not found:/i.test(text)) return "missing";
  if (/usage limit|rate limit|quota|exhausted|too many requests|\b429\b/i.test(text)) return "limit";
  if (/log ?in|sign ?in|not authenticated|unauthenticated|unauthorized|\b401\b|auth(?:entication)? (?:required|failed)|credentials/i.test(text)) return "login";
  if (result?.status === null || /ETIMEDOUT|timed out|timeout/i.test(text)) return "timeout";
  return "error";
}

// agy: plan 모드(읽기 위주)로 headless 실행. 프롬프트는 `--print=` 로 붙인다(-p 는 뒤따르는 플래그를 프롬프트로 삼킨다).
// codex: 읽기 전용 샌드박스, 프롬프트는 stdin.
const commandFor = (backend, prompt) => {
  if (backend === "codex") return { cmd: "codex", args: ["exec", "--sandbox", "read-only", "--skip-git-repo-check", "-"], input: prompt };
  return { cmd: "agy", args: ["--mode", "plan", "--print-timeout", "280s", `--print=${prompt}`], input: "" };
};

/** 교차 실행처 한 곳에서 리뷰를 돌린다. 던지지 않고 {ok, output} 또는 {ok:false, reason, detail} 을 돌려준다. */
export function runCross(backend, prompt, { invoke = run, exists = (b) => !!which(b) } = {}) {
  if (!CROSS_BACKENDS.includes(backend)) return { ok: false, reason: "error", detail: `unknown backend ${backend}` };
  if (!String(prompt ?? "").trim()) return { ok: false, reason: "error", detail: "empty prompt" };
  const secrets = secretPaths(prompt);
  if (secrets.length) return { ok: false, reason: "secret-path", detail: `prompt names secret files: ${secrets.join(", ")}` };
  const { cmd, args, input } = commandFor(backend, redactSecrets(prompt));
  if (!exists(cmd)) return { ok: false, reason: "missing", detail: `${cmd} not installed` };
  const r = invoke(cmd, args, { input, timeoutMs: TIMEOUT_MS });
  if (!r.ok) return { ok: false, reason: classifyFailure(r), detail: redactSecrets(String(r.stderr ?? "").trim().split("\n").slice(-3).join(" | ")).slice(0, 300) };
  if (!r.stdout.trim()) return { ok: false, reason: "error", detail: "empty response" };
  return { ok: true, output: r.stdout };
}

/**
 * 요청한 실행처로 돌리고, 실패하면 claude 로 대체한다.
 * claudeModel 이 null 이면 claude 를 이 러너가 돌리지 않는다 — fallback:true 로 알리고 호출자(Agent)가 돌린다.
 * record 는 기록용이라 비밀값과 대화 내용이 없다.
 */
export function runWithFallback(backend, prompt, { claudeModel = null, invoke = run, exists, claudeRun } = {}) {
  if (!backend || backend === "claude") {
    return { used: "claude", requested: "claude", fallback: claudeModel === null, record: { requested: "claude", used: "claude" } };
  }
  const r = runCross(backend, prompt, { invoke, exists });
  if (r.ok) return { used: backend, requested: backend, output: r.output, record: { requested: backend, used: backend } };
  const record = { requested: backend, used: "claude", reason: r.reason, detail: r.detail };
  if (claudeModel === null) return { used: "claude", requested: backend, fallback: true, record };
  const output = runClaudeReviewer(claudeModel, redactSecrets(prompt), claudeRun);
  return { used: "claude", requested: backend, output, record };
}

/** 대체 기록 한 줄(JSONL). */
export const logLine = (record, at = new Date()) => JSON.stringify({ at: at.toISOString(), ...record }) + "\n";

function parseArgs(argv) {
  const get = (f) => { const i = argv.indexOf(f); return i > -1 ? argv[i + 1] : undefined; };
  return { backend: argv[0], fallback: get("--fallback") ?? null, log: get("--log"), label: get("--label") };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { backend, fallback, log, label } = parseArgs(process.argv.slice(2));
  const prompt = readFileSync(0, "utf8");
  let res;
  try {
    res = runWithFallback(backend, prompt, { claudeModel: fallback });
  } catch (error) {
    process.stderr.write(`${redactSecrets(error.message)}\n`);
    process.exit(1);
  }
  if (log) appendFileSync(log, logLine({ ...(label ? { label } : {}), ...res.record }));
  if (res.fallback) {
    // claude 는 호출자가 Agent 로 돈다: 사유를 stderr 에 한 줄로 알리고, 교차 실패면 코드 3.
    process.stderr.write(`${JSON.stringify(res.record)}\n`);
    process.exit(res.requested === "claude" ? 0 : FALLBACK_EXIT);
  }
  process.stdout.write(res.output);
}
