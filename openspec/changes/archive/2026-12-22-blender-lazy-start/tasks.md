# blender-lazy-start

- [x] T1. 가짜 ssh 로 지연 기동 실패 테스트 작성
  - Files: Test `tests/lib/desktop-blender-lazy.test.ts`
  - Interfaces: Consumes `desktop-blender.mjs mcp` (stdio JSON-RPC) · Produces 없음
  - Steps:
    - [x] 실패 테스트 작성:
      ```ts
      it("initialize 와 tools/list 만으로는 ssh 를 실행하지 않는다", async () => {
        const s = start();
        await s.handshake();
        await s.request("tools/list");
        expect(s.sshCalls()).toEqual([]);
      });
      ```
    - [x] 실패 확인: Run `npx vitest run tests/lib/desktop-blender-lazy.test.ts` · Expected: FAIL
  - Grade: 중 — 프로세스 통합 테스트
  - Done when: 현재 코드에서 시작 시 ssh 실행 때문에 실패한다

- [x] T2. 지연 기동 프록시 구현
  - Files: Create `plugins/nereus-game/lib/desktop-blender/lazy-mcp.mjs` · Modify `plugins/nereus-game/lib/desktop-blender/desktop-blender.mjs` · Test `tests/lib/desktop-blender-lazy.test.ts`
  - Interfaces: Consumes `buildSshArgs`, `buildMcpCommand` · Produces `serveLazy({ spawnCatalog, startSession })` (종료 코드를 resolve)
  - Steps:
    - [x] 최소 구현:
      ```js
      const needsBlender = (m) => m.method === "tools/call" || m.method === "resources/read";
      let session = null; // Promise, 동시 호출이 공유한다
      const ensure = () => (session ??= startSession(initParams).catch((e) => { session = null; throw e; }));
      ```
    - [x] 통과 확인: Run `npx vitest run tests/lib/desktop-blender-lazy.test.ts tests/lib/desktop-blender.test.ts` · Expected: PASS
  - Grade: 중 — 수명주기가 있는 프록시
  - Done when: (a)~(e)와 heavy-lock·포트 사용 중 테스트가 통과한다

- [x] T3. 문서 갱신
  - Files: Modify `plugins/nereus-game/lib/desktop-blender/README.md` · `plugins/nereus-game/skills/asset/SKILL.md`
  - Interfaces: 없음
  - Steps:
    - [x] 확인: Run `npm test` · Expected: PASS
  - Grade: 하 — 문구
  - Done when: 지연 기동·heavy-lock·`DESKTOP_BLENDER_LOCK_OWNER` 가 README 에 적혀 있다

- [x] T4. heavy-lock 획득·해제와 주인 선언 [flow]
  - Files: Create `plugins/nereus-game/lib/desktop-blender/heavy-lock.mjs` · Modify `lazy-mcp.mjs`, `desktop-blender.mjs` · Test `tests/lib/desktop-blender-lazy.test.ts`
  - Interfaces: Consumes `serveLazy` · Produces `acquireScript(lockDir, owner)`, `releaseScript(lockDir, owner, pid)`, 도구 `desktop_lock`, `desktop_release`
  - Steps:
    - [x] 실패 테스트 작성:
      ```ts
      it("잠금이 없으면 잡고 띄운 뒤 세션이 끝나면 지운다", async () => {
        const s = await start();
        await s.handshake();
        await s.call();
        expect(fs.existsSync(s.lockDir)).toBe(true);
        s.child.stdin!.end();
        await until(() => !fs.existsSync(s.lockDir));
      });
      ```
    - [x] 실패 확인: Run `npx vitest run tests/lib/desktop-blender-lazy.test.ts` · Expected: FAIL
    - [x] 최소 구현: 임시 디렉터리 rename 획득, 분리된 감시 프로세스 해제
    - [x] 통과 확인: Run `npm test` · Expected: PASS
  - Grade: 상 — 동시성과 정리 경로
  - Done when: 세 경우·정리 경로·동시 획득 테스트가 통과한다

- [x] T5. 유휴 자동 반납과 테스트 ssh 차단 [flow]
  - Files: Create `plugins/nereus-game/lib/desktop-blender/idle.mjs`, `tests/guard/ssh` · Modify `lazy-mcp.mjs`, `desktop-blender.mjs`, `vitest.config.ts` · Test `tests/lib/desktop-blender-lazy.test.ts`
  - Interfaces: Consumes `serveLazy`, rust-blender-mcp `render status`·`file save_copy` · Produces `idlePolicy(env) => { ms, prepare(callTool) }`
  - Steps:
    - [x] 실패 테스트 작성:
      ```ts
      it("유휴 시간이 지나면 복구 사본을 저장하고 내린다", async () => {
        const s = await running({ DESKTOP_BLENDER_IDLE_MINUTES: "0.005" });
        await until(() => !fs.existsSync(s.lockDir));
        expect(s.log().some((e) => e.kind === "tool:file")).toBe(true);
      });
      ```
    - [x] 실패 확인: Run `npx vitest run tests/lib/desktop-blender-lazy.test.ts` · Expected: FAIL
    - [x] 최소 구현: 호출이 없을 때만 타이머, 상태 확인·save_copy 성공 뒤에만 drop
    - [x] 통과 확인: Run `npx vitest run --maxWorkers=2` · Expected: PASS
  - Grade: 중 — 타이머와 경합
  - Done when: 자동 반납·유지 조건·경합·재기동 안내 테스트가 통과한다

- [x] T6. 실측 결함 수정(READY 전 끊김의 잠금, 반납 확인)
  - Files: Modify `heavy-lock.mjs`, `desktop-blender.mjs` · Test `tests/lib/desktop-blender-lazy.test.ts`
  - Interfaces: Consumes `runReaper` · Produces `waitGone(cfg, pid)`
  - Steps:
    - [x] 실패 확인: Run `npx vitest run tests/lib/desktop-blender-lazy.test.ts` · Expected: FAIL
    - [x] 통과 확인: Run `npx vitest run --maxWorkers=2` · Expected: PASS
  - Grade: 중 — 원인이 확인된 수정
  - Done when: 늦게 뜨는 Blender 와 반납 확인 테스트가 통과한다

## Global Constraints
Node 표준 라이브러리만. 데스크탑에서 Blender 를 띄우지 않는다. 토큰은 환경변수로만. 버전 올리기·push 없음.
