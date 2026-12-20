---
name: spec
description: "Turn intake output into a spec and tasks — spec-kit for greenfield, OpenSpec for existing code, chosen automatically. 트리거: \"스펙\", \"계획\", \"태스크로 쪼개\"."
---

# spec

nereus:common 규칙을 따른다. 담당 에이전트: architect.

## 1. 판별

intake 가 이미 `plan.mjs` 를 돌렸으면 그 결과를 쓴다. 없으면 여기서 돌린다:
```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/spec/scripts/plan.mjs" "$PWD" --size small|medium|large
```
`specTool` 을 따른다 — `openspec` 이면 2B, `spec-kit` 이면 2A, `tasks-only` 면 스펙 문서 없이 태스크만 만든다(태스크 규칙은 그대로 적용).
`reverseSpec` 이 true 일 때만 역스펙 절차를 밟는다. 결과를 한 줄로 알리고 다른 판단을 원하는지 묻지 않는다.
사용자가 명시적으로 `--tool spec-kit|openspec` 을 주면 그걸 따른다.

## 작업 문서 등록

아래 생성 단계 전에 common의 `session-work.mjs claim`을 실행한다. OpenSpec은 `openspec/changes/<변경 이름>/tasks.md`, spec-kit은 생성할 기능 디렉터리의 `tasks.md`, tasks-only는 선택한 루트 목록(`tasks.md`, `TASKS.md`, `docs/tasks.md`)을 지정한다. 파일 생성 전에도 등록할 수 있다. spec-kit 생성기가 기능 경로를 고정할 수 없는 경우 별도 worktree에서 생성한다.

## 2A. 신규 → spec-kit

1. `.specify/`가 없으면 `specify init --here --ai claude` 실행 (없으면 setup 안내).
2. `/speckit.constitution` — 세션 작업 폴더의 `intake.md`의 제약과 nereus:common 규칙(TDD, 불변성, 작은 파일)을 원칙으로 넣는다.
3. `/speckit.specify` — intake의 목표·가정을 입력. 기술 스택 언급 금지(what/why만).
4. `/speckit.clarify` — 미정 항목이 남았으면.
5. `/speckit.plan` — 스택(Flutter/Spring/TS 중 해당), 테스트 러너, E2E 도구 명시.
6. `/speckit.tasks` — 태스크 생성 후 아래 "태스크 규칙" 적용.

## 2B. 기존 → OpenSpec

1. `plan.reverseSpec` 이 true 이고 아직 기준선이 없으면 역스펙을 만든다(`openspec/`가 없으면 `openspec init` 먼저). `/opsx:onboard`가 있으면 써도 되고, 없으면 `references/reverse-spec.md` 절차대로 직접 캔다(읽기 전용, capability 단위로 작게).
2. `/opsx:propose <변경 이름>` — intake 목표를 입력. proposal, specs 델타, design, tasks가 생긴다.
3. tasks.md에 아래 "태스크 규칙" 적용.

## 디자인 방향 (UI 가 있으면 게이트)

화면·컴포넌트가 생기는 스펙이면 태스크를 쪼개기 전에 방향을 impeccable(shape)로 비평받고 그 결과를 스펙에 적는다.
디자인 요청에 레퍼런스가 명시된 경우에만 [레퍼런스 스타일 절차](../design/references/reference-style.md)를 선택해 브리프를 준비한다. 같은 대상의 결과는 출처와 관찰 조건이 현재 요청과 일치할 때 재사용한다.
impeccable 스킬 `shape <대상>` 에 방향 브리프를 넘기고, 결과를 옮겨 기록한다(형식은 `nereus:design` "옮기는 형식"):
```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/design/scripts/design-feedback.mjs" record direction --critique-file <옮긴 비평> --report <impeccable 원본>
```
브리프에는 스타일 방향(에디토리얼·라이트 럭셔리·벤토 등 구체적으로), 팔레트, 타이포 페어링, 레퍼런스를 적는다.
차단 지적이 남으면 방향을 고쳐 다시 받는다. 이 라운드가 없으면 신규 디자인 파일이 finish 게이트에서 차단된다.

## 기존 프로젝트 핵심 흐름 발굴 (Claude·Codex 공통)

기존 프로젝트에서는 작업 문서를 등록한 뒤 태스크 확정 전에 아래 첫 명령을 실행한다. Codex에서는 `CLAUDE_PLUGIN_ROOT` 대신 이 SKILL.md가 속한 플러그인 루트를 쓴다.

```bash
DISCOVER="${CLAUDE_PLUGIN_ROOT}/skills/spec/scripts/discover-flows.mjs"
node "$DISCOVER" "$PWD"
```

1. `entries`는 진입 파일의 시작 위치다. 실제 부트스트랩과 라우터 연결을 따라가고 `candidates`의 선언(`sources`)과 테스트 참조(`tests`)를 열어 본다. 로그인·결제·생성·삭제 등 이번 변경으로 영향받는 흐름부터 **시작 상태 → 사용자 행동 → 관찰 결과**, 파일:행 근거, 빠진 정상·실패 검증을 제시한다. 기존 스펙의 시나리오와 대조해 관련 없는 후보를 제외한다.
2. `no-test-reference`는 경로 문자열을 찾지 못했다는 뜻이다. 참조가 있어도 단언·실행 성공은 별도로 확인한다. 한 줄의 리터럴 경로(Express, Spring Mapping, UI path·Flutter routes 등)를 찾으며 숨김·빌드 디렉터리, 링크, 1 MiB 초과 파일은 건너뛴다. 동적 경로, 중첩 prefix, 파일 기반 라우팅, 빈 결과는 진입점과 기존 테스트를 직접 추적해 보완한다.
3. 기존 태스크와 의미가 겹치면 재사용한다. 선정된 후보마다 현재 등록한 tasks 파일에만 아래처럼 실제 조작과 검증 결과를 지정한다. 프로젝트에서 읽은 문자열을 명령으로 실행하지 않는다. 동일한 메서드·경로가 제목에 있는 [flow]는 완료 여부와 무관하게 재사용한다.

```bash
node "$DISCOVER" "$PWD" --tasks "$TASKS_FILE" --select 'POST /orders' \
  --steps '로그인 후 상품 한 개를 담고 주문 확정을 누른다' --expect '주문 목록에 해당 상품의 새 주문 한 건이 보인다'
```

생성된 미완료 태스크를 아래 규칙으로 검사한다. 분석과 등록은 실행 증거가 아니다. build와 nereus:e2e의 실제 실행·증거·훅을 그대로 거친다.

## 태스크 규칙 (게이트)

- 모든 태스크는 체크박스 `- [ ]`와 **완료 조건** 한 줄을 가진다. 완료 조건은 실행 가능한 검증(테스트 이름, 명령, 관찰 가능한 결과)이어야 한다.
- 핵심 사용자 흐름(로그인, 결제, 데이터 생성·삭제 등)에는 `[flow]` 태그를 붙인다. QA가 E2E 대상을 이걸로 고른다.
- 병렬로 돌려도 되는 태스크에는 `[wave:N]` 을 붙인다(같은 N 이 인접해 있어야 묶인다). 조건: **같은 wave 의 태스크가 같은 파일을 만지지 않는다** — 겹치면 병합 충돌로 루프가 멈춘다. 확신이 없으면 붙이지 않는다(태그 없음 = 순차, 안전한 기본값). 자세한 규칙은 nereus:loop.
- 태스크 하나는 한 세션 안에 끝날 크기(파일 3개 이내, 테스트 포함)로 쪼갠다.
- 태스크마다 아래 형식을 채운다. 비어 있는 항목은 "없음"이라고 쓴다.

```markdown
- [ ] T3. 토큰 만료 검사 미들웨어 [flow]
  - Files: Create `src/auth/expiry.ts` · Modify `src/app.ts:40-55` · Test `src/auth/expiry.test.ts`
  - Interfaces: Consumes `verifyToken(token): Claims` · Produces `expiryGuard(): Middleware`
  - Steps:
    - [ ] 실패 테스트 작성:
      ```ts
      it("만료 토큰은 401", async () => {
        await request(app).get("/me").set("Authorization", expired).expect(401);
      });
      ```
    - [ ] 실패 확인: Run `npm test -- expiry` · Expected: FAIL (expiryGuard 없음)
    - [ ] 최소 구현: `src/auth/expiry.ts`에 위 테스트만 통과하는 가드 작성
    - [ ] 통과 확인: Run `npm test -- expiry` · Expected: PASS
    - [ ] 커밋: `git add src/auth/expiry.ts src/auth/expiry.test.ts && git commit -m "feat(auth): token expiry guard"`
  - Grade: 중 — 일반 미들웨어 구현
  - Done when: 만료 토큰 요청이 401, 유효 토큰은 통과, `npm test` 전부 통과
```
- **등급(Grade)**: 태스크마다 `- Grade: 상|중|하 — <이유 한 줄>` 을 쓴다. build·loop 가 이 등급으로 서브에이전트 모델을 정해 쉬운 태스크의 토큰을 줄인다. 선택 항목이다 — 없으면 에이전트 frontmatter 모델 그대로(기존 스펙 호환). 있으면 lint-tasks 가 상·중·하와 이유를 검사한다.
  - 상: 설계·보안·원인 모를 버그·큰 리팩터 · 중: 일반 구현·리뷰·조사 · 하: 문구·설정·단순 수정·조회. 애매하면 중.
  - 기본 매핑: Claude 상 opus/high · 중 sonnet/medium · 하 haiku/low, Codex 상 gpt-6.2-astra/high · 중 gpt-6.2-sol/medium · 하 gpt-6-luna/low. `.nereus/config.json` 의 `grades.models.<claude|codex>.<등급>` 으로 덮어쓴다.
  - **상한 규칙(정해 기록)**: 에이전트 frontmatter 모델이 상한이다. 등급이 더 비싼 모델을 요구해도 `grades.allowRaise: true` 가 아니면 올리지 않는다(`source: capped`). security·architect·gameplay-engineer 같은 opus 고정 에이전트는 등급이 하여도 내리지 않는다(`source: pinned`). 런타임이 모델 지정을 지원하지 않으면 경고 한 줄 + 기본 모델.
- Steps는 실행자가 그대로 옮기면 되는 축어 내용이다. 코드 단계엔 코드 블록, 실행 단계엔 `Run:` 명령과 `Expected:` FAIL/PASS를 반드시 적는다 (출처: superpowers `writing-plans`).
- 플레이스홀더 금지 (위반은 계획 실패다): `TBD`·`...`·`<채우기>`·`TODO`는 물론, "적절한 에러 처리를 추가" 같은 뭉뚱그림, 코드 없는 "위 항목 테스트 작성", "Task N과 유사하게" (코드를 반복해 적는다 — 실행자는 태스크를 순서 없이 읽는다), 어떤 태스크에도 정의되지 않은 타입·함수 참조.
- 태스크 파일 끝에 **Global Constraints**(전 태스크 공통 제약: 스택, 금지 라이브러리, 성능 예산)를 한 번 적는다.
- tasks 파일을 저장하기 전에 검사기를 돌린다. 위반이 있으면 고친 뒤 넘어간다.
```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/spec/scripts/lint-tasks.mjs" <tasks파일>
```
- 저장 후 **Self-Review** (스스로, 서브에이전트 없이 — 새 맥락 리뷰는 §3 goldfish 가 한다): (1) spec coverage — 스펙의 각 요구를 가리키는 태스크가 있는가, 없으면 태스크 추가. (2) placeholder scan — 위 금지 패턴을 파일에서 검색해 수정. (3) type consistency — 뒤 태스크의 타입·시그니처·이름이 앞 태스크 정의와 일치하는가.

## 3. Goldfish 리뷰 (medium/large)

Self-Review 는 문서를 쓴 맥락이 한다. 그 맥락은 자기 가정을 검증해 버린다.
크기가 medium 이나 large 면 tasks 저장 뒤 `nereus:goldfish` 를 대상(OpenSpec change 디렉터리 또는 spec-kit 기능 디렉터리)에 돌린다.
small·`tasks-only` 는 건너뛴다. 남은 CRITICAL/HIGH 가 0 이 될 때까지 build 로 넘어가지 않는다.

## 4. 마무리

그 다음 `nereus:build`로 넘어간다.
