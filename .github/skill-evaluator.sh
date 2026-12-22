#!/usr/bin/env bash
# SkillEvaluator Tier 1 을 모든 플러그인 스킬에 돌린다. 키 없이 도는 결정론 검사다.
# 참고용이다: 기존 지적이 남아 있어 실패해도 잡을 막지 않는다. 대신 무엇이 실패했는지 경고로 드러낸다.
# 막는 게이트는 .github/skillspector/scan-all.sh 다.
#
# 사용: .github/skill-evaluator.sh [동시 실행 수]
set -uo pipefail
cd "$(dirname "$0")/.."
jobs="${1:-$(nproc 2>/dev/null || echo 4)}"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT

run_one() { # run_one <보고 디렉터리> <스킬 경로> <검사>
  local id="${2#plugins/}"
  id="${id%/}"
  local log="$1/${id//\//_}.$3"
  if ! skillevaluator "$3" "$2" > "$log.log" 2>&1; then echo "$id: $3" > "$log.failed"; fi
}
export -f run_one

for s in plugins/*/skills/*/; do
  for check in validate quality-check security-scan lint-scripts pii-scan; do
    printf '%s\0%s\0' "$s" "$check"
  done
done | xargs -0 -n 2 -P "$jobs" bash -c 'run_one "$0" "$1" "$2"' "$out"

shopt -s nullglob
total=("$out"/*.log)
failed=("$out"/*.failed)
echo "검사 ${#total[@]}건, 실패 ${#failed[@]}건 (동시 ${jobs}개)"
[ "${#failed[@]}" -eq 0 ] && exit 0
cat "${failed[@]}" | sort
[ -n "${GITHUB_ACTIONS:-}" ] && echo "::warning::SkillEvaluator 지적 ${#failed[@]}건 (참고용, 로그 확인)"
for f in "${failed[@]}"; do
  echo "::group::$(cat "$f")"
  tail -n 40 "${f%.failed}.log"
  echo "::endgroup::"
done
exit 0
