// 설정 로더. 기본값 ← 사용자 전역 ← 프로젝트 순으로 깊은 병합. 입력은 변경하지 않는다.
import fs from "node:fs";
import path from "node:path";
import { userConfigDir, projectStateDir } from "./paths.mjs";

export const DEFAULTS = Object.freeze({
  secondOpinion: "egm", // "egm"(OCR+EGM) | "codex"(+Codex) | "none"(OCR만) | ["ocr","egm"] 같은 배열. 이전 값 both·gemini 는 egm 으로 읽는다
  reviewerBackend: "claude", // goldfish·review 새 맥락 리뷰어의 실행처: "claude"(기본) | "codex" | "agy". CLI 없음·로그인 안 됨·한도·시간 초과면 claude 로 대체하고 기록한다
  crossModel: null, // "codex" | "agy" — 리뷰어 중 1명(crossReviewer, 생략하면 단계의 마지막)만 다른 계열로 돌리는 교차 모델 옵션
  tdd: { exclude: ["**/migrations/**", "**/*.config.*", "**/*.d.ts", "**/generated/**", "**/*.g.dart", "**/*.freezed.dart"] },
  pdf: { engine: "typst", font: "Noto Sans KR" },
  image: { backend: "auto" }, // auto | web | api
  commitQuality: { block: ["secret", "env_file"], warn: ["debug_log"], exclude: [], maxReport: 8 }, // 안전 문제만 차단, 스타일은 경고
  learnings: { minConfidence: 0.7, limit: 8, maxChars: 900 }, // SessionStart 주입 예산 (토큰 절약)
  gate: { exclude: [] }, // 완료 무결성 검사 제외. "glob" 은 그 파일의 모든 범주, { glob, category } 는 그 범주만 (예: 분류기 자체, 픽스처, 인용 데이터)
  design: { enforce: "block", exclude: [], widths: [320, 768, 1440], systemGenerator: "ui-ux-pro-max" }, // 디자인 표면 변경은 impeccable 비평 라운드 없이는 finish 게이트를 통과하지 못한다. systemGenerator: "none" 이면 방향 생성(0단계)을 건너뛴다
  loop: { extraAllowedTools: [] }, // 루프 서브세션에 추가로 허용할 Bash 패턴. 환경별 프록시(예: "Bash(rtk:*)")를 여기서 더한다. push·권한 상승은 더해도 걸러진다
  grades: { enabled: true, allowRaise: false, models: {} }, // 태스크 등급(상·중·하)별 서브에이전트 모델. models.claude|codex.<등급> = { model, effort } 로 기본 매핑(상 opus/high·중 sonnet/medium·하 haiku/low, codex gpt-6.2-astra·gpt-6.2-sol·gpt-6-luna)을 덮어쓴다. allowRaise 가 false 면 에이전트 frontmatter 모델보다 비싼 모델로 올리지 않는다
  videoGate: { enforce: "block", freshMinutes: 20 }, // 유료 영상·이미지 생성: OpenMontage 밖 배치 스크립트는 차단, 모든 유료 호출은 .nereus/budget.json 예산(사이트 잔액 기준) 안에서만. "warn" | "off" 로 완화
});

const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function deepMerge(base, over) {
  const out = { ...base };
  for (const [k, v] of Object.entries(over ?? {})) {
    out[k] = isPlain(v) && isPlain(base?.[k]) ? deepMerge(base[k], v) : v;
  }
  return out;
}

export function mergeConfig(defaults, ...layers) {
  return layers.reduce((acc, layer) => deepMerge(acc, layer), deepMerge({}, defaults));
}

function readJson(readFile, file) {
  try {
    return JSON.parse(readFile(file));
  } catch {
    return {};
  }
}

export function loadConfig({ cwd = process.cwd(), userDir = userConfigDir(), projectDir = projectStateDir(cwd), readFile = (p) => fs.readFileSync(p, "utf8") } = {}) {
  const user = readJson(readFile, path.join(userDir, "config.json"));
  const project = readJson(readFile, path.join(projectDir, "config.json"));
  return mergeConfig(DEFAULTS, user, project);
}
