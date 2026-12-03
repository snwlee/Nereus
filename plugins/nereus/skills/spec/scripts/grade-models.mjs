// 태스크 등급(상·중·하) → 서브에이전트 모델·effort. 순수 함수 + CLI.
// 규칙(정본: openspec/changes/2026-12-03-task-grade-models):
//  - 등급이 없거나 모르는 값이면 아무것도 바꾸지 않는다(에이전트 frontmatter 모델 그대로).
//  - 에이전트 frontmatter 모델은 상한이다. 등급이 더 비싼 모델을 요구해도 grades.allowRaise 가 true 가 아니면 올리지 않는다.
//  - opus 고정 에이전트(AGENT_TIERS 가 opus)는 등급이 낮아도 내리지 않는다.
//  - 런타임이 모델 지정을 지원하지 않으면(runtime: "none") 경고 한 줄을 남기고 기본 모델로 간다.
// 사용: node grade-models.mjs --grade 하 [--agent nereus/backend] [--runtime claude|codex|none]
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { AGENT_TIERS } from "./model-tiers.mjs";
import { loadConfig } from "../../../hooks/scripts/lib/config.mjs";

const GRADES = Object.freeze(["상", "중", "하"]);
const g = (model, effort) => Object.freeze({ model, effort });
export const DEFAULT_GRADE_MODELS = Object.freeze({
  claude: Object.freeze({ 상: g("opus", "high"), 중: g("sonnet", "medium"), 하: g("haiku", "low") }),
  codex: Object.freeze({ 상: g("gpt-6.2-astra", "high"), 중: g("gpt-6.2-sol", "medium"), 하: g("gpt-6-luna", "low") }),
});

const RANK = ["haiku", "sonnet", "opus", "fable"];
const rank = (m) => RANK.indexOf(m); // -1 = 비교할 수 없는 모델(커스텀 ID)
const validEntry = (e) => e && typeof e.model === "string" && e.model && typeof e.effort === "string" && e.effort;

const GRADE_RE = /^\s*(?:-\s*)?(?:Grade|등급)\s*:\s*(상|중|하)\s*(?:[—–-]\s*(.*?))?\s*$/;
export function parseGrade(line) {
  const m = String(line ?? "").match(GRADE_RE);
  return m ? { grade: m[1], reason: m[2] ?? "" } : null;
}

/** tasks 본문에서 헤더 텍스트가 `taskText` 인 태스크의 Grade 줄(다음 태스크 전까지)을 찾는다. */
export function gradeOfTask(tasksMd, taskText) {
  let inside = false;
  for (const raw of String(tasksMd ?? "").split("\n")) {
    const h = raw.match(/^-\s*\[[ xX]\]\s*(.+?)\s*$/);
    if (h) { if (inside) return null; inside = h[1] === taskText; continue; }
    if (inside) { const p = parseGrade(raw); if (p) return p.grade; }
  }
  return null;
}

/** grades 설정의 잘못된 값을 "어떤 키가 무슨 값이라 왜 틀렸는지" 문장 배열로 돌려준다. 순수 함수, 비어 있으면 정상. */
export function validateGrades(cfg) {
  if (cfg === undefined || cfg === null) return [];
  const show = (v) => JSON.stringify(v);
  const out = [];
  for (const k of ["enabled", "allowRaise"]) {
    if (cfg[k] !== undefined && typeof cfg[k] !== "boolean") out.push(`grades.${k} = ${show(cfg[k])} — true/false 여야 한다`);
  }
  for (const [rt, table] of Object.entries(cfg.models ?? {})) {
    if (!Object.hasOwn(DEFAULT_GRADE_MODELS, rt)) { out.push(`grades.models.${rt} — 런타임은 claude/codex 만 안다`); continue; }
    for (const [grade, e] of Object.entries(table ?? {})) {
      if (!GRADES.includes(grade)) out.push(`grades.models.${rt}.${grade} — 등급은 상·중·하 만 쓴다`);
      else if (!validEntry(e)) out.push(`grades.models.${rt}.${grade} = ${show(e)} — { model, effort } 객체여야 한다`);
    }
  }
  return out;
}

const keep = (agentModel, warning = null) => ({ model: agentModel ?? null, effort: null, source: "default", warning });

/** @returns {{model: string|null, effort: string|null, source: "grade"|"capped"|"pinned"|"default", warning: string|null}} */
export function resolveTaskModel({ grade, agent, agentModel, runtime = "claude", config = {} } = {}) {
  const cfg = config?.grades ?? {};
  if (cfg.enabled === false || !GRADES.includes(grade)) return keep(agentModel);
  if (!Object.hasOwn(DEFAULT_GRADE_MODELS, runtime)) {
    return keep(agentModel, `경고: 이 런타임은 서브에이전트 모델 지정을 지원하지 않아 등급(${grade})을 무시하고 기본 모델로 진행한다.`);
  }
  const over = cfg.models?.[runtime]?.[grade];
  const target = validEntry(over) ? over : DEFAULT_GRADE_MODELS[runtime][grade];
  if (runtime !== "claude") return { model: target.model, effort: target.effort, source: "grade", warning: null };

  const tier = agent ? AGENT_TIERS[agent] : undefined;
  const ceiling = agentModel ?? tier?.model;
  // opus 고정 에이전트는 내리지 않는다. 고정 effort 도 함께 유지한다.
  if (tier?.model === "opus") return { model: "opus", effort: tier.effort, source: "pinned", warning: null };
  if (ceiling && cfg.allowRaise !== true && rank(target.model) > rank(ceiling) && rank(ceiling) >= 0) {
    return { model: ceiling, effort: tier?.effort ?? target.effort, source: "capped", warning: null };
  }
  return { model: target.model, effort: target.effort, source: "grade", warning: null };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const a = process.argv.slice(2);
  const val = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const agent = val("--agent");
  const r = resolveTaskModel({ grade: val("--grade"), agent, agentModel: val("--agent-model") ?? (agent ? AGENT_TIERS[agent]?.model : undefined), runtime: val("--runtime") ?? "claude", config: loadConfig({ cwd: process.cwd() }) });
  process.stdout.write(JSON.stringify(r) + "\n");
}
