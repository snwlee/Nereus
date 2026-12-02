# nereus-rea

리버스 엔지니어링 하네스. 분석 엔진은 공식 [rea](https://github.com/morluto/rea)(npm `rea-agents`, MIT)이고, 이 플러그인은 rea 가 하지 않는 네 가지만 더한다.

| 더하는 것 | 어디 |
|---|---|
| 권한 게이트 — 사람이 만든 권한 기록 없이는 rea 호출을 막고, 기록 밖 대상·출력·오리진·실행 모드를 막는다. 에이전트는 기록·서명을 만들 수 없다 | `hooks/scripts/rea-gate.mjs` |
| rea 밖 대상 분기 — 영상·웹 애니메이션·UI·이미지·Java 아카이브 | `skills/rea/SKILL.md` §2 |
| 재구현 종료 판정 — 사람이 서명한 동등성 체크리스트, 필수 항목 연속 두 번 통과 | `lib/parity.mjs`, `skills/rea/references/reconstruct.md` |
| Node 범위 확인 — rea 7 은 Node `^22.23.4 \|\| ^24.22.1 \|\| >=26.12.1` | `lib/cli.mjs node` |

## 설치

1. 이 마켓플레이스에서 `nereus-rea` 를 설치한다.
2. 공식 엔진: `/plugin marketplace add morluto/rea` 뒤 `/plugin install rea@rea` (`/nereus:setup` 이 안내한다).
3. 분석하려는 프로젝트에서 사람이 권한 기록을 만든다:
   ```bash
   node <nereus-rea>/lib/cli.mjs authz init --basis owned --requester 나 --approver 나 \
     --reference "자사 앱" --purpose "동작 확인" --mode static --target /abs/app --expires 2027-01-31
   ```

## 설정

`reaGate.enforce` — `block`(기본) · `warn` · `off`. 사용자 `~/.config/nereus/config.json`(또는 `$NEREUS_HOME`, Windows `%APPDATA%\nereus`)이 정하고, 프로젝트 `.nereus/config.json` 은 더 엄격하게만 바꿀 수 있다(받아 온 저장소가 게이트를 끄지 못하게).
이 설정은 rea 호출 검사에만 적용된다. 기록·서명·게이트 설정을 에이전트가 쓰는 것은 설정과 무관하게 막힌다.

## 하지 않는 것

보호 해제·크랙·DRM·안티치트·탐지 우회. 그런 목적의 권한 기록은 무효다.
