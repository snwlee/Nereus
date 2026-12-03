# 태스크 등급별 서브에이전트 모델 선택

## Why
쉬운 태스크(문구·설정)도 담당 에이전트 모델 그대로 돌아 토큰이 낭비된다. 오너 승인 2026-12-03.

## What
- spec 태스크 형식에 `Grade: 상|중|하 — 이유` (선택). lint-tasks 가 형식을 검사.
- `skills/spec/scripts/grade-models.mjs`: 등급→모델·effort 순수 함수 + CLI. 설정 `grades` 로 덮어쓰기.
- loop-runner 가 등급 태스크 서브세션에 `--model/--effort` 적용. build 는 4.5절 절차로 Agent 호출에 적용.

## 규칙 (결정)
1. 등급 없음·무효 값·`grades.enabled:false` → 변경 없음(frontmatter 모델).
2. frontmatter 모델이 상한: 등급 모델이 더 비싸면 `grades.allowRaise:true` 없이는 올리지 않는다(capped).
3. opus 고정 에이전트(AGENT_TIERS 가 opus)는 등급과 무관하게 유지(pinned).
4. 런타임이 모델 지정 미지원이면 경고 한 줄 + 기본 모델.
5. goldfish·review 의 reviewerBackend/crossModel 은 건드리지 않는다.
