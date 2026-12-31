- [x] T1. 게임 착수와 교체 요청 연결
  - Files: plugins/nereus-game/nereus-extension.json, plugins/nereus-game/skills/craft/SKILL.md, tests/smoke/game-wiring.test.ts
  - Interfaces: routePrompt → craft 또는 unity → asset, 교체 시 asset 직접 연결
  - Steps: Run: npm test -- game-wiring · Expected: FAIL 후 게임 요청만 연결하고 PASS
  - Grade: 중 — 라우팅 회귀 검증
  - Done when: 게임 착수와 재사용은 연결되고 비게임 예시는 기존 결과 유지
- [x] T2. 후보 선정부터 실측과 기록까지 명시
  - Files: plugins/nereus-game/skills/asset/SKILL.md, plugins/nereus-game/skills/unity/SKILL.md, tests/smoke/game-wiring.test.ts
  - Interfaces: asset → 엔진 담당자 → perf
  - Steps: Run: npm test -- game-wiring · Expected: FAIL 후 권리·승인·실측 조건을 명시하고 PASS
  - Grade: 중 — 누락 조건 검증
  - Done when: game-wiring과 변경 스펙 검증 통과

- [x] T3. OpenGame 후보 비교와 선택 취득
  - Files: plugins/nereus-game/lib/opengame.mjs, tests/smoke/opengame.test.ts, asset·unity 스킬
  - Interfaces: JSON 계획 → 공개 API → 후보 또는 임시 파일·기록
  - Steps: Run: npm test -- opengame game-wiring · Expected: FAIL → PASS
  - Grade: 중
  - Done when: 실패·권리·재배포 회귀와 OpenSpec 검증 통과

- [x] T4. SimReady 소품 검색과 단일 취득
  - Files: plugins/nereus-game/lib/simready.mjs, asset·unity 스킬, tests/smoke/simready.test.ts
  - Interfaces: JSON → HF 메타데이터 → 검토한 GLB와 표시 기록
  - Steps: Run: npm test -- simready opengame game-wiring · Expected: FAIL → PASS
  - Grade: 중
  - Done when: 권리·예산·범위·실패 회귀와 전체 검사 통과

- [x] T5. Git 일반 파일과 LFS 파일의 실취득 검증
  - Files: plugins/nereus-game/lib/simready.mjs, tests/smoke/simready.test.ts
  - Interfaces: 고정 버전 HEAD → 크기·객체 ID 확인 → 단일 GET
  - Steps: Run: npm test -- simready · Expected: FAIL → PASS
  - Grade: 중
  - Done when: 일반 Git·LFS 해시, 버전·크기 거부 및 임시 샘플 정리 확인

- [x] T6. Fab 검색과 선택 반입 [flow]
  - Files: 양쪽 lib/megascans.mjs, tests/smoke/megascans.test.ts
  - Interfaces: Fab → 로컬 선택 → 런타임 검증
  - Steps: Run: npm test -- megascans · Expected: FAIL → PASS
  - Grade: 중
  - Done when: 양쪽 단독 실행과 차단 및 연결 테스트 통과

- [x] T7. 실사 최적화 절차 연결
  - Files: asset, unity, threejs SKILL.md
  - Interfaces: Fab → 로컬 선택 → 런타임 검증
  - Steps: Run: npm test -- megascans · Expected: FAIL → PASS
  - Grade: 중
  - Done when: 양쪽 단독 실행과 차단 및 연결 테스트 통과

- [x] T8. 양쪽 검색어 연결
  - Files: 양쪽 nereus-extension.json
  - Interfaces: Fab → 로컬 선택 → 런타임 검증
  - Steps: Run: npm test -- megascans · Expected: FAIL → PASS
  - Grade: 중
  - Done when: 양쪽 단독 실행과 차단 및 연결 테스트 통과

## Global Constraints
기존 Vitest 사용. 공개 메타데이터 조회 외 외부 전송·설치·구매 금지. 성능은 게임별 목표 예산을 따른다.
