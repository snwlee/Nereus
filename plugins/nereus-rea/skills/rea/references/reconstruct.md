# 재구현 — 동등성 체크리스트

개념 출처: Speedrunlab/reverse-engineer-anything-self-learning-loop (MIT) §2·§7 — 체크리스트, 두 번 연속 통과. 코드는 가져오지 않았다.

"한 번 만들고 됐다고 하는" 실패를 막는다. 원본에서 **관찰된 동작**을 항목으로 적고, 사람이 그 목록에 서명하고,
재구현이 필수 항목을 **연속 두 번** 근거와 함께 통과해야 끝난다.

## 파일

`.nereus/rea/parity.json` — 에이전트가 쓴다.

```json
{
  "items": [
    { "id": "sync-retry", "tier": "must", "check": "오프라인에서 저장 → 온라인 복귀 30초 안에 서버 반영", "source": "Evidence ev-12" },
    { "id": "conflict-ui", "tier": "should", "check": "충돌 시 두 버전을 나란히 보여준다", "source": "Evidence ev-19" }
  ],
  "reviews": [
    { "at": "2026-12-03T10:00:00Z", "results": {
      "sync-retry": { "status": "pass", "evidence": "npm test -- sync-retry (exit 0, 3 passed)" },
      "conflict-ui": { "status": "fail" } } }
  ]
}
```

`.nereus/rea/parity.signature.json` — **사람만**. 에이전트 쓰기는 훅이 막는다.

## 절차

1. **항목 제안** — rea Evidence 에서 관찰된 동작만 항목으로. 각 항목에 `source`(Evidence ID)를 단다.
   추정 동작은 항목이 아니라 열린 질문으로 보고한다. `must` 는 사용자가 "이게 안 되면 다른 것"이라고 할 것만.
2. **서명** — 사용자에게 항목을 보여주고 서명을 요청한다:
   `! node "<nereus-rea>/lib/cli.mjs" parity sign --by 이름`
   서명은 항목의 해시를 담는다. 항목을 고치면 서명이 무효가 되고 다시 받아야 한다 — 기준을 몰래 낮출 수 없다.
3. **구현** — 일반 Nereus 흐름(build 의 TDD)으로. 원본 코드를 옮겨 쓰지 않는다. 관찰된 동작을 새 설계로 만든다.
4. **리뷰** — 검증을 실제로 돌린 뒤 `reviews` 끝에 하나를 덧붙인다(앞 리뷰를 고치지 않는다). `at` 은 그때의 ISO 시각이다 — 같은 시각·거꾸로 된 두 리뷰는 한 번으로 센다. 두 리뷰 사이에는 다시 돌린 검증이 있어야 한다.
   - `status`: `pass` · `fail` · `untestable`
   - `pass` 에는 `evidence` 를 반드시 — 실행한 명령과 결과, 출력 해시, 비교 캡처의 Evidence ID. 없으면 실패로 센다.
   - 원본과 비교가 필요한 항목은 같은 시나리오를 원본·재구현에 돌린 캡처를 비교한다(rea `compare_process_captures`·`compare_web_screenshots` 등, 기록 범위 안에서).
5. **판정** — `node "<nereus-rea>/lib/cli.mjs" parity verdict`

| 출력 | 뜻 | 할 일 |
|---|---|---|
| `done: true` | 서명 유효, 필수 항목이 마지막 두 리뷰 연속 근거 있는 통과 | 완료 보고에 출력 전문을 붙인다 |
| `needsHuman` | 마지막 리뷰에서 검증 불가인 필수 항목 | 사람에게 판정을 요청한다 |
| `stalled: true` | 세 리뷰 동안 점수가 오르지 않았다 | 접근을 바꾼다. 두 번째 정체면 멈추고 묻는다 |
| `score` | 마지막 리뷰의 필수 통과 비율 | 진행 보고에 쓴다 |

판정은 **권고**이고 자기 보고다 — 리뷰는 에이전트가 쓰고, 강제되는 것은 서명된 항목·시각 순서·근거 문자열뿐이다. 코어 finish 게이트에 끼어들지 않는다. 그래서 `done:false` 인데 "완료"라고 말하는 것은 규칙 위반이고, `evidence` 는 다시 실행할 수 있는 명령과 결과로 쓴다.

## 하지 않는 것

- 원본의 보호 장치(라이선스 확인·무결성 검사·안티치트)를 재현하거나 우회하는 항목.
- 원본 자산(이미지·문구·상표)을 그대로 옮기는 항목.
- 디컴파일 코드를 그대로 붙여 넣은 구현.
