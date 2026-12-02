// 설정 → 리뷰어별 실행처(claude|codex|agy). goldfish 단계 리뷰어와 review EGM 페르소나가 함께 쓴다.
//   reviewerBackend: 모든 리뷰어의 실행처 (기본 claude)
//   crossModel:      codex|agy — 리뷰어 1명만 다른 계열로 돌린다 (reviewerBackend 보다 우선)
//   crossReviewer:   crossModel 이 가리킬 리뷰어 이름 (생략하면 목록의 마지막)
import { which } from "../../../hooks/scripts/lib/exec.mjs";
import { BACKENDS, CROSS_BACKENDS } from "./cross-reviewer.mjs";

// 모르는 값은 claude 다 — 오타가 리뷰를 끄거나 엉뚱한 CLI 를 부르지 않게 한다.
const known = (v) => (BACKENDS.includes(v) ? v : "claude");

/** 리뷰어 이름 배열에 실행처를 배정한다. 순수 함수. */
export function resolveBackends(cfg = {}, names = []) {
  const all = known(cfg.reviewerBackend);
  const out = Object.fromEntries(names.map((n) => [n, all]));
  if (CROSS_BACKENDS.includes(cfg.crossModel) && names.length) {
    const target = names.includes(cfg.crossReviewer) ? cfg.crossReviewer : names[names.length - 1];
    out[target] = cfg.crossModel;
  }
  return out;
}

/**
 * 배정에 CLI 설치 여부를 반영한다. 없는 CLI 는 계획 단계에서 claude 로 내리고 사유를 남긴다.
 * (로그인·한도·시간 초과는 실행해 봐야 알므로 cross-reviewer 의 런타임 대체가 맡는다.)
 */
export function planBackends(cfg, names, exists = (bin) => !!which(bin)) {
  const wanted = resolveBackends(cfg, names);
  const backends = {};
  const fallbacks = [];
  for (const [reviewer, requested] of Object.entries(wanted)) {
    if (requested !== "claude" && !exists(requested)) {
      backends[reviewer] = "claude";
      fallbacks.push({ reviewer, requested, used: "claude", reason: "missing" });
    } else {
      backends[reviewer] = requested;
    }
  }
  return { backends, fallbacks };
}
