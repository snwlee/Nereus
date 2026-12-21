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

## Global Constraints
Node 표준 라이브러리만. 데스크탑에서 Blender 를 띄우지 않는다. 토큰은 환경변수로만. 버전 올리기·push 없음.
