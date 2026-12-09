## Why
Nano Banana 3(2026-12-08)가 투명 배경·객체 편집·레이어/SVG 출력을 낸다. 무료 웹 세션으로 되는 것과 유료 API 전용인 것을 실측으로 가르고, 유료 SVG 는 비용 승인 뒤에만 쓰는 옵트인으로 붙인다.

## What Changes
- `nereus:image` 에 웹 기능표(투명 PNG·객체 편집·캐릭터 일관성 = 웹, 업스케일·마스크·SVG = API 전용)와 실측 예제 추가.
- `skills/image/scripts/nb3-svg.mjs`: `gemini-nano-banana-3` SVG 옵트인(예상 비용 → 승인 게이트 → 호출). 키는 CredStore 주입 env, 없으면 건너뜀.
- `nereus:design` 에 에셋·아이콘 단계 안내, 라우터에 투명·편집·SVG 트리거 추가.
- gemini-web(claude-skills) 문서는 별도 PR.
