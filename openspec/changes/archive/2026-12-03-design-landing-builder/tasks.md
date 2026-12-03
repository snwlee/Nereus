# Tasks — design-landing-builder

순서: T1 → T2 → T3 → T4 → T5, 순차. T3~T5 는 같은 테스트 파일 `tests/skills/design-builders-docs.test.ts` 를 차례로 늘린다.
각 태스크는 그 태스크의 "통과 확인" 명령이 모두 통과하면 끝난다.
값의 정본은 `openspec/changes/2026-12-03-design-landing-builder/specs/design-builders/spec.md` 다. 아래 테스트가 그 값을 그대로 옮긴다.
T1·T2 동안 `page-kind.mjs` 는 어느 SKILL.md 도 참조하지 않는다. T3 이 참조를 더한다.

- [x] T1. 분류·선택 함수
  - Files: Create `plugins/nereus/skills/design/scripts/page-kind.mjs` · Test `tests/skills/design-page-kind.test.ts`
  - Interfaces:
    - 함수: `pageKind({ brief, files })` · `tasteState(inventory, enabledMaps)` · `readiness({ nodeVersion, chromePath })` · `builderFor(kind, { taste, ready })` · `versionNote(taste)`
    - 상수: `SIGNALS` · `TASTE_ID = "taste-skill@taste-skill"` · `TASTE_MARKETPLACE = "Leonxlnx/taste-skill"` · `TASTE_SKILL = "taste-skill:design-taste-frontend"` · `TASTE_AUDITED_VERSION = "2.5.1"` · `TASTE_INSTALL` · `TASTE_ENABLE`
  - Steps:
    - [ ] 실패 테스트 작성:
      ```ts
      import { describe, it, expect } from "vitest";
      import { pageKind, tasteState, readiness, builderFor, versionNote, SIGNALS, TASTE_INSTALL, TASTE_ENABLE } from "../../plugins/nereus/skills/design/scripts/page-kind.mjs";
      const kind = (brief: string, files?: string[]) => pageKind({ brief, files }).kind;
      const on = { installed: true, enabled: true, version: "2.5.1" };
      const go = { ok: true, notReady: [] };
      describe("design-builders.page-kind", () => {
        it("기준 표", () => {
          expect(SIGNALS.landing.brief).toEqual(["랜딩", "마케팅 페이지", "마케팅 사이트", "회사 소개", "홈페이지", "웹사이트", "프로모션 페이지", "제품 소개 페이지", "브랜드 사이트", "포트폴리오 사이트", "landing", "landing page", "marketing page", "marketing site", "homepage", "website", "company site"]);
          expect(SIGNALS.app.brief).toEqual(["대시보드", "관리자", "관리 화면", "관리 페이지", "어드민", "백오피스", "편집기", "앱 화면", "설정 화면", "dashboard", "admin", "back office", "backoffice", "settings page"]);
          expect(SIGNALS.landing.files).toEqual(["landing", "(landing)", "(marketing)"]);
          expect(SIGNALS.app.files).toEqual(["admin", "dashboard", "settings", "(admin)", "(dashboard)", "(app)"]);
        });
        it("파일 없는 신규 랜딩", () => expect(pageKind({ brief: "카페 랜딩페이지 만들어줘" })).toEqual({ kind: "landing", signals: ["랜딩"] }));
        it("회사 웹사이트", () => expect(kind("Build our company website")).toBe("landing"));
        it("복수형", () => expect(kind("three marketing pages for the launch")).toBe("landing"));
        it("폼·회원가입은 신호 아님", () => expect(kind("문의 폼과 회원가입 버튼이 있는 랜딩")).toBe("landing"));
        it("한 대상에 랜딩과 대시보드", () => expect(kind("마케팅 사이트와 관리자 대시보드")).toBe("app"));
        it("관리 화면 반례", () => expect(kind("프로모션 페이지 관리 화면")).toBe("app"));
        it("알려진 오분류 landing→app", () => expect(kind("대시보드 미리보기 섹션이 있는 SaaS 랜딩")).toBe("app"));
        it("단어 경계: administration 은 admin 아님", () => expect(kind("Administration platform landing page")).toBe("landing"));
        it("editor 는 신호 아님", () => expect(kind("photo editor app landing")).toBe("landing"));
        it("대소문자", () => expect(kind("LANDING for our startup")).toBe("landing"));
        it("앱 내부 marketing 폴더", () => expect(kind("", ["src/lib/marketing/sync.ts"])).toBe("unknown"));
        it("확장자를 뗀 파일 이름", () => expect(pageKind({ brief: "", files: ["src/pages/Landing.tsx"] })).toEqual({ kind: "landing", signals: ["file:landing"] }));
        it("브리프 랜딩·파일 앱", () => expect(kind("랜딩", ["src/admin/Users.tsx"])).toBe("app"));
        it("Windows 경로 구분자", () => expect(pageKind({ brief: "", files: ["src\\app\\(marketing)\\page.tsx"] })).toEqual({ kind: "landing", signals: ["file:(marketing)"] }));
        it("signals 순서와 중복 제거", () => expect(pageKind({ brief: "랜딩 랜딩 대시보드", files: ["src/landing/a.tsx"] }).signals).toEqual(["랜딩", "file:landing", "대시보드"]));
        it("신호 없음", () => expect(pageKind({ brief: "버튼 색 바꿔줘" })).toEqual({ kind: "unknown", signals: [] }));
      });
      describe("design-builders.builder", () => {
        it("실행 가능한 랜딩", () => expect(builderFor("landing", { taste: on, ready: go })).toEqual({ builder: "taste-skill", skill: "taste-skill:design-taste-frontend" }));
        it("앱", () => expect(builderFor("app", { taste: on, ready: go })).toEqual({ builder: "default" }));
        it("unknown", () => expect(builderFor("unknown", { taste: on, ready: go })).toEqual({ builder: "default" }));
        it("미설치이면서 요건 미충족", () => expect(builderFor("landing", { taste: { installed: false, enabled: false, version: null }, ready: { ok: false, notReady: ["node<22"] } })).toEqual({ builder: "default", install: TASTE_INSTALL, notReady: ["node<22"] }));
        it("설치됐지만 비활성", () => expect(builderFor("landing", { taste: { installed: true, enabled: false, version: "2.5.1" }, ready: go })).toEqual({ builder: "default", enable: TASTE_ENABLE }));
        it("요건 미충족", () => expect(builderFor("landing", { taste: on, ready: { ok: false, notReady: ["no-chrome"] } })).toEqual({ builder: "default", notReady: ["no-chrome"] }));
        it("설치·활성 명령", () => {
          expect(TASTE_INSTALL).toEqual(["nereus:skill-audit 로 Leonxlnx/taste-skill 점검", "claude plugin marketplace add Leonxlnx/taste-skill", "claude plugin install taste-skill@taste-skill --scope project"]);
          expect(TASTE_ENABLE).toEqual(["claude plugin enable taste-skill@taste-skill --scope project"]);
        });
        it("tasteState", () => {
          expect(tasteState([], [])).toEqual({ installed: false, enabled: false, version: null });
          expect(tasteState([{ name: "taste-skill@taste-skill", enabled: true, version: "2.5.1" }], [])).toEqual({ installed: true, enabled: true, version: "2.5.1" });
          expect(tasteState([{ name: "taste-skill@taste-skill", enabled: false }], [{}, { "taste-skill@taste-skill": true }])).toEqual({ installed: true, enabled: true, version: null });
          expect(tasteState([{ name: "taste-skill@taste-skill", enabled: true }], [{ "taste-skill@taste-skill": false }])).toEqual({ installed: true, enabled: false, version: null });
          expect(tasteState([{ name: "taste-skill@copycat", enabled: true, version: "9" }], [])).toEqual({ installed: false, enabled: false, version: null });
        });
        it("readiness", () => {
          expect(readiness({ nodeVersion: "v20.20.2", chromePath: "" })).toEqual({ ok: false, notReady: ["node<22", "no-chrome"] });
          expect(readiness({ nodeVersion: "v24.1.0", chromePath: null })).toEqual({ ok: false, notReady: ["no-chrome"] });
          expect(readiness({ nodeVersion: "v22.0.0", chromePath: "/usr/bin/chromium" })).toEqual({ ok: true, notReady: [] });
          expect(readiness({ nodeVersion: "garbage", chromePath: "/x" })).toEqual({ ok: false, notReady: ["node<22"] });
        });
        it("versionNote", () => {
          expect(versionNote(on)).toBeNull();
          expect(versionNote({ installed: false, enabled: false, version: null })).toBeNull();
          expect(versionNote({ installed: true, enabled: true, version: "2.6.0" })).toBe("taste-skill 2.6.0 은 Nereus 가 기준으로 삼은 2.5.1 과 다르다 — skill-audit 로 다시 점검");
          expect(versionNote({ installed: true, enabled: true, version: null })).toBe("taste-skill 버전을 알 수 없다 — skill-audit 로 다시 점검");
        });
      });
      ```
    - [ ] 실패 확인: Run `npx vitest run tests/skills/design-page-kind.test.ts` · Expected: FAIL (모듈 없음)
    - [ ] 최소 구현:
      - `SIGNALS` 는 위 테스트의 네 배열 그대로.
      - 브리프는 `brief.toLowerCase()`. 신호에 한글(`/[가-힣]/`)이 있으면 `includes`. 아니면 신호를 이스케이프(`s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")`)해 `new RegExp("\\b" + e + "s?\\b")` 로 찾는다.
      - 파일은 `f.split(/[\\/]/)` 로 나눈 세그먼트를 소문자로 바꾼다. 마지막 세그먼트는 그대로와 `/\.[^.]+$/` 를 뗀 이름 둘 다 후보다. 후보가 신호와 `===` 이면 `"file:" + 신호`.
      - `signals` 는 landing 브리프 → landing 파일 → app 브리프 → app 파일 순으로 모은 뒤 `Set` 으로 중복 제거. app 신호가 있으면 `app`, landing 만 있으면 `landing`, 없으면 `unknown`.
      - `tasteState`: `inventory.find((r) => r.name === TASTE_ID)`. 없으면 미설치. 있으면 `enabled` 는 `r.enabled === true` 로 시작해, `enabledMaps` 를 차례로 보며 `TASTE_ID` 키가 있는 맵의 값(`=== true`)으로 덮는다. `version` 은 `r.version ?? null`. `pageKind` 는 `files` 가 없으면 `[]` 로 본다. 공백이 든 영어 신호("landing page")는 이스케이프 뒤 공백을 그대로 둔다.
      - `readiness`: `/^v?(\d+)/` 가 안 맞거나 주 버전 < 22 면 `node<22`. `chromePath` 가 거짓 값이면 `no-chrome`.
      - `builderFor`: spec 표를 위에서부터 첫 일치. `notReady` 는 `ready.ok` 가 false 일 때만 넣는다.
      - `TASTE_INSTALL` 은 `` `nereus:skill-audit 로 ${TASTE_MARKETPLACE} 점검` ``, `` `claude plugin marketplace add ${TASTE_MARKETPLACE}` ``, `` `claude plugin install ${TASTE_ID} --scope project` `` 이고, `TASTE_ENABLE` 은 `` [`claude plugin enable ${TASTE_ID} --scope project`] `` 이다. `builderFor` 의 `skill` 은 `TASTE_SKILL`, `versionNote` 의 비교값은 `TASTE_AUDITED_VERSION` 을 쓴다.
    - [ ] 통과 확인: Run `npx vitest run tests/skills/design-page-kind.test.ts` · Expected: PASS
  - Done when: 위 통과 확인 명령이 통과

- [x] T2. `main()` CLI·기록
  - Files: Modify `plugins/nereus/skills/design/scripts/page-kind.mjs` · Test `tests/skills/design-page-kind-cli.test.ts`
  - Interfaces: Consumes `readInventory`(import `../../../hooks/scripts/lib/plugin-inventory.mjs`) · `which`(import `{ which as whichFn }` from `../../../hooks/scripts/lib/exec.mjs`) · Produces `findChrome({ env = process.env, which = whichFn, exists = fs.existsSync, platform = process.platform } = {})` · `main({ argv, env, cwd, home, platform, out, err })` → 종료코드
  - Steps:
    - [ ] 실패 테스트 작성:
      ```ts
      import { it, expect } from "vitest";
      import { spawnSync } from "node:child_process";
      import fs from "node:fs";
      import os from "node:os";
      import path from "node:path";
      import { main, findChrome } from "../../plugins/nereus/skills/design/scripts/page-kind.mjs";
      const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "pk-"));
      const writeJson = (p: string, v: unknown) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(v)); };
      const homeWith = (enabled: boolean, version = "2.5.1") => {
        const h = tmp();
        writeJson(path.join(h, ".claude/plugins/installed_plugins.json"), { plugins: { "taste-skill@taste-skill": [{ installPath: h, version }] } });
        writeJson(path.join(h, ".claude/settings.json"), { enabledPlugins: { "taste-skill@taste-skill": enabled } });
        return h;
      };
      const call = (argv: string[], { home = tmp(), cwd = tmp(), env = {} as Record<string, string> } = {}) => {
        const o: string[] = []; const e: string[] = [];
        const code = main({ argv, env, cwd, home, platform: "linux", out: (s: string) => o.push(s), err: (s: string) => e.push(s) });
        return { code, json: o.length ? JSON.parse(o.join("")) : null, err: e.join(""), cwd };
      };
      const log = (cwd: string) => fs.readFileSync(path.join(cwd, ".nereus/design/builder-log.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
      const ready = { NEREUS_NODE_VERSION: "v24.0.0", NEREUS_CHROME_PATH: "/usr/bin/chromium" };
      it("설치 기록 없음 + 기록", () => {
        const r = call(["카페 랜딩"]);
        expect(r.code).toBe(0); expect(r.json).toMatchObject({ kind: "landing", builder: "default" }); expect(r.json.install).toHaveLength(3);
        expect(log(r.cwd)[0]).toMatchObject({ brief: "카페 랜딩", files: [], builder: "default" });
      });
      it("설치 안내는 프로젝트당 한 번", () => {
        const cwd = tmp(); call(["카페 랜딩"], { cwd }); const r = call(["카페 랜딩"], { cwd });
        expect(r.json.install).toBeUndefined(); expect(r.json.installShown).toBe(true);
      });
      it("손상된 설치 기록은 미설치", () => {
        const h = tmp(); fs.mkdirSync(path.join(h, ".claude/plugins"), { recursive: true });
        fs.writeFileSync(path.join(h, ".claude/plugins/installed_plugins.json"), "{깨짐");
        expect(call(["카페 랜딩"], { home: h }).json.builder).toBe("default");
      });
      it("Node 20 호스트", () => {
        const r = call(["카페 랜딩"], { home: homeWith(true), env: { NEREUS_NODE_VERSION: "v20.20.2", NEREUS_CHROME_PATH: "" } });
        expect(r.json.notReady).toEqual(["node<22", "no-chrome"]); expect(r.json.envOverrides).toEqual(["NEREUS_NODE_VERSION", "NEREUS_CHROME_PATH"]);
      });
      it("실행 가능", () => {
        const r = call(["카페 랜딩"], { home: homeWith(true), env: ready });
        expect(r.json).toMatchObject({ builder: "taste-skill", skill: "taste-skill:design-taste-frontend" }); expect(r.json).not.toHaveProperty("versionNote");
      });
      it("envOverrides 는 변수가 없으면 키 없음", () => expect(call(["버튼"]).json).not.toHaveProperty("envOverrides"));
      it("버전 불명은 versionNote", () => {
        const h = tmp();
        writeJson(path.join(h, ".claude/plugins/installed_plugins.json"), { plugins: { "taste-skill@taste-skill": [{ installPath: h }] } });
        writeJson(path.join(h, ".claude/settings.json"), { enabledPlugins: { "taste-skill@taste-skill": true } });
        expect(call(["카페 랜딩"], { home: h, env: ready }).json.versionNote).toBe("taste-skill 버전을 알 수 없다 — skill-audit 로 다시 점검");
      });
      it("프로젝트 settings.local 로 켬", () => {
        const cwd = tmp(); writeJson(path.join(cwd, ".claude/settings.local.json"), { enabledPlugins: { "taste-skill@taste-skill": true } });
        const r = call(["카페 랜딩"], { home: homeWith(false), cwd, env: ready });
        expect(r.json).not.toHaveProperty("enable"); expect(r.json.builder).toBe("taste-skill");
      });
      it("--kind 로 바꿈", () => { const r = call(["대시보드", "--kind", "landing"]); expect(r.json.kind).toBe("landing"); expect(r.json.signals.at(-1)).toBe("kind-override"); });
      it("--kind landing 뒤 kind 로 versionNote", () => expect(call(["대시보드", "--kind", "landing"], { home: homeWith(true, "2.6.0"), env: ready }).json.versionNote).toContain("2.6.0"));
      it("검사 순서: --kind 가 먼저", () => { const r = call(["x", "--kind", "unknown", "--fallback", ""]); expect(r.code).toBe(2); expect(r.err).toContain("--kind"); });
      it("기록의 files 는 파싱된 배열", () => { const r = call(["카페 랜딩", "--files", "a.tsx, b.tsx"]); expect(log(r.cwd)[0].files).toEqual(["a.tsx", "b.tsx"]); });
      it("--kind app", () => expect(call(["카페 랜딩", "--kind", "app"], { home: homeWith(true), env: ready }).json.builder).toBe("default"));
      it("--files 공백·빈 항목", () => expect(call(["--files", "src/admin/a.tsx, src/landing/b.tsx,"]).json.kind).toBe("app"));
      it("잘못된 인자는 2", () => {
        expect(call(["x", "--kind", "unknown"]).code).toBe(2);
        expect(call(["x", "--kind"]).code).toBe(2);
        expect(call(["x", "--nope"]).code).toBe(2);
        expect(call(["x", "--fallback", ""]).code).toBe(2);
      });
      it("폴백 기록", () => {
        const r = call(["카페 랜딩", "--fallback", "gate.mjs 실행 오류"]);
        expect(r.code).toBe(0); expect(r.json).toBeNull();
        expect(log(r.cwd).at(-1)).toMatchObject({ brief: "카페 랜딩", fallback: "gate.mjs 실행 오류" });
      });
      it("긴 브리프는 200자", () => { const r = call(["랜".repeat(300)]); expect(log(r.cwd)[0].brief).toHaveLength(200); });
      it("기록 실패는 경고만", () => {
        const cwd = tmp(); fs.writeFileSync(path.join(cwd, ".nereus"), "파일");
        const r = call(["카페 랜딩"], { cwd });
        expect(r.code).toBe(0); expect(r.json.builder).toBe("default"); expect(r.err).not.toBe("");
      });
      it("앱이면 versionNote 없음", () => expect(call(["대시보드"], { home: homeWith(true, "2.6.0"), env: ready }).json).not.toHaveProperty("versionNote"));
      it("두 번째 위치 인자는 무시", () => expect(call(["카페 랜딩", "대시보드"]).json.kind).toBe("landing"));
      it("손상된 프로젝트 settings 는 빈 맵", () => {
        const cwd = tmp(); fs.mkdirSync(path.join(cwd, ".claude")); fs.writeFileSync(path.join(cwd, ".claude/settings.json"), "[1]");
        expect(call(["카페 랜딩"], { home: homeWith(true), cwd, env: ready }).json.builder).toBe("taste-skill");
      });
      it("findChrome", () => {
        expect(findChrome({ env: { CHROME_PATH: "/opt/c" }, which: () => null, exists: (p: string) => p === "/opt/c", platform: "linux" })).toBe("/opt/c");
        expect(findChrome({ env: { CHROME_PATH: "/gone" }, which: (n: string) => (n === "chromium" ? "/usr/bin/chromium" : null), exists: () => false, platform: "linux" })).toBe("/usr/bin/chromium");
        expect(findChrome({ env: {}, which: () => null, exists: (p: string) => p.includes("Chromium.app"), platform: "darwin" })).toContain("Chromium.app");
        expect(findChrome({ env: { ProgramFiles: "C:\\PF" }, which: () => null, exists: (p: string) => p.startsWith("C:\\PF"), platform: "win32" })).toBe("C:\\PF\\Google\\Chrome\\Application\\chrome.exe");
        expect(findChrome({ env: {}, which: () => null, exists: (p: string) => p.endsWith("msedge.exe"), platform: "win32" })).toBe("C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe");
        expect(findChrome({ env: {}, which: () => null, exists: (p: string) => p.endsWith(".exe"), platform: "linux" })).toBeNull();
      });
      it("진입부 스모크", () => {
        const cli = path.join(process.cwd(), "plugins/nereus/skills/design/scripts/page-kind.mjs");
        const env = { ...process.env, HOME: tmp(), USERPROFILE: tmp() };
        delete (env as any).NEREUS_NODE_VERSION; delete (env as any).NEREUS_CHROME_PATH; delete (env as any).CHROME_PATH;
        const r = spawnSync(process.execPath, [cli, "카페 랜딩"], { cwd: tmp(), encoding: "utf8", env });
        expect(r.status).toBe(0); expect(JSON.parse(r.stdout).kind).toBe("landing");
      });
      ```
    - [ ] 실패 확인: Run `npx vitest run tests/skills/design-page-kind-cli.test.ts` · Expected: FAIL (main 없음)
    - [ ] 최소 구현:
      - `findChrome` 은 spec 의 다섯 단계. macOS 목록은 `platform === "darwin"`, Windows 목록은 `platform === "win32"` 일 때만 본다. Windows 경로는 `path.win32.join(env.ProgramFiles ?? "C:\\Program Files", "Google", "Chrome", "Application", "chrome.exe")` 와 `path.win32.join(env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)", "Microsoft", "Edge", "Application", "msedge.exe")`.
      - `main` 은 spec "CLI" 요구사항의 인자 1~5, 출력, 기록을 그대로 따른다. 파싱 예외는 `try/catch` 로 잡아 `err(메시지 + "\n")` 후 2. 출력은 `out(JSON.stringify(결과) + "\n")`.
      - `readEnabled(file)`: 파일을 `JSON.parse` 해 `enabledPlugins` 가 객체(배열 아님)면 그것, 읽기·파싱 실패나 그 밖이면 `{}`. 활성 맵 세 파일에 쓴다.
      - 기록: `fs.mkdirSync(dir, { recursive: true })` 와 `fs.appendFileSync` 를 `try/catch` 로 감싸 실패하면 `err("builder-log 기록 실패: " + 메시지 + "\n")`. `at` 은 `new Date().toISOString()`, `brief` 는 `brief.slice(0, 200)`.
      - `findChrome` 기본 `which` 는 현재 프로세스의 PATH 를 본다. `main` 에 주입한 `env` 는 PATH 탐색에 쓰지 않는다.
      - 순서: (1) 인자 파싱 (2) `--kind` 값 검사 — 틀리면 `err("--kind 는 landing·app 만 받는다\n")` 후 2 (3) `--fallback` 검사 — 빈 문자열이면 2, 값이 있으면 인벤토리·settings·readiness 를 읽지 않고 `{ at, brief, files, fallback }` 기록만 하고 0, `out` 은 부르지 않는다 (4) `pageKind` 후 `--kind` 가 있으면 kind 를 바꾸고 signals 끝에 `kind-override` (5) 바뀐 kind 로 `builderFor`·`versionNote`·`installShown` 계산.
      - 인벤토리는 `readInventory({ pluginsFile: path.join(home, ".claude/plugins/installed_plugins.json"), settingsFile: path.join(home, ".claude/settings.json") })`. 활성 맵은 `readEnabled` 로 `home/.claude/settings.json` → `cwd/.claude/settings.json` → `cwd/.claude/settings.local.json` 순서.
      - `envOverrides` 는 `NEREUS_NODE_VERSION` → `NEREUS_CHROME_PATH` 순서로, `env` 에 키가 있으면(빈 문자열 포함) 넣는다.
      - 기록의 `files` 는 `--files` 를 파싱한 배열(없으면 `[]`)이고, 선택·폴백 기록 둘 다 같다.
      - 값이 없는 키(`undefined`·`null`·빈 배열)는 출력 객체에 넣지 않는다.
      - `installShown`: 기록 파일을 줄 단위로 읽어 `install` 키가 있는 줄이 있으면 `install` 을 빼고 `installShown: true`. 파일을 읽지 못하거나 깨진 줄은 기록 없음으로 본다.
      - 진입부: `process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href` (`pathToFileURL` 은 `node:url`) 일 때 `process.exit(main({ argv: process.argv.slice(2), env: process.env, cwd: process.cwd(), home: os.homedir(), platform: process.platform, out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }))`.
    - [ ] 통과 확인: Run `npx vitest run tests/skills/design-page-kind-cli.test.ts tests/skills/design-page-kind.test.ts` · Expected: PASS
  - Done when: 위 통과 확인 명령이 통과

- [x] T3. design·setup SKILL 문서
  - Files: Modify `plugins/nereus/skills/design/SKILL.md` · Modify `plugins/nereus/skills/setup/SKILL.md` · Test `tests/skills/design-builders-docs.test.ts`
  - Interfaces: Consumes T2 CLI
  - Steps:
    - [ ] 실패 테스트 작성(새 파일):
      ```ts
      import { it, expect } from "vitest";
      import fs from "node:fs";
      const read = (p: string) => fs.readFileSync(p, "utf8");
      it("design 문구", () => {
        const s = read("plugins/nereus/skills/design/SKILL.md");
        for (const t of ['node "${CLAUDE_PLUGIN_ROOT}/skills/design/scripts/page-kind.mjs"', "builder 가 default 면 taste-skill 을 부르지 않는다", "taste-skill `gate.mjs` 통과는 완료 조건이 아니다", "--fallback", "builder-log.jsonl", "kind 와 signals 를 한 줄로 알린다", "page-kind.mjs 가 실패하면 default"]) expect(s).toContain(t);
      });
      it("setup 문구", () => {
        const s = read("plugins/nereus/skills/setup/SKILL.md");
        for (const t of ["claude plugin marketplace add Leonxlnx/taste-skill", "claude plugin install taste-skill@taste-skill --scope project", "Node 22+"]) expect(s).toContain(t);
        expect(s.indexOf("- taste-skill(")).toBeGreaterThan(s.indexOf("- impeccable:"));
      });
      ```
    - [ ] 실패 확인: Run `npx vitest run tests/skills/design-builders-docs.test.ts` · Expected: FAIL
    - [ ] 최소 구현: design SKILL.md 의 `## 3단계` 줄 바로 위에 아래 절을 그대로 넣는다.
      ~~~markdown
      ## 빌더 — 랜딩일 때만 taste-skill

      대상(페이지·화면 하나)마다 **0단계보다 먼저** 한 번 분류한다:
      ```bash
      node "${CLAUDE_PLUGIN_ROOT}/skills/design/scripts/page-kind.mjs" "브리프 한 줄" --files "src/app/(marketing)/page.tsx"
      ```
      결과는 `.nereus/design/builder-log.jsonl` 에 남는다. page-kind.mjs 가 실패하면 default 로 만들고(0 이 아닌 종료코드나 JSON 이 아닌 출력) 그 사실을 한 줄로 알린다.
      - `builder: "taste-skill"` → 0단계를 건너뛰고 direction 브리프를 직접 쓴다(0단계 파일이 이미 있으면 그것을 쓴다). direction 라운드 뒤 `taste-skill:design-taste-frontend` 스킬로 구현한다.
      - `builder: "default"` → 지금까지의 방식. **builder 가 default 면 taste-skill 을 부르지 않는다** — taste-skill 은 모든 페이지에 첫 화면(히어로) 진입 애니메이션과 페이지마다 연출 장면(dealt moment)을 넣으라고 지시한다(Leonxlnx/taste-skill 커밋 952435f SKILL.md 7–8·44–45행).
      - kind 가 `unknown`·`app` 이면 kind 와 signals 를 한 줄로 알린다. 사용자가 종류를 말하면 `--kind landing` 또는 `--kind app` 으로 다시 부른다.
      - `install`·`enable`·`notReady`(`node<22`·`no-chrome`)·`versionNote` 가 있으면 그 내용을 한 줄로 알리고 default 로 진행한다.
      - 한 요청에 랜딩과 앱 화면이 섞이면 대상마다 그 대상만 설명하는 브리프와 파일 목록으로 따로 부른다. 나눌 수 없으면 app 이다.
      - taste-skill 을 부를 수 없거나 도중 오류로 멈추면 같은 브리프·파일에 `--fallback "사유"` 를 붙여 기록하고, 만들어진 파일로 곧바로 visual 라운드를 받은 뒤 default 로 고친다.
      - **taste-skill `gate.mjs` 통과는 완료 조건이 아니다.** direction·visual 라운드와 finish 게이트가 최종이다. 두 결과가 다르면 impeccable 기준으로 고친다. 한 대상의 visual 이 연속 두 번 REVISE 면 `--fallback "visual 연속 REVISE"` 로 기록하고 그 대상은 default 로 고친다.
      ~~~
    - [ ] 최소 구현: setup SKILL.md §3 목록의 `- impeccable:` 줄 바로 아래에 한 줄을 넣는다.
      ~~~markdown
      - taste-skill(랜딩·마케팅 페이지 빌더, MIT(커밋 952435f 확인), nereus:design 이 랜딩일 때만 부른다): 랜딩을 만드는 저장소에만, 설치 전 `nereus:skill-audit` 로 Leonxlnx/taste-skill 점검 → `claude plugin marketplace add Leonxlnx/taste-skill` → `claude plugin install taste-skill@taste-skill --scope project`. Node 22+ 와 Chrome·Edge·Chromium 이 필요하다. 다른 마켓플레이스의 같은 이름 사본은 설치하지 않는다
      ~~~
    - [ ] 통과 확인: Run `npx vitest run tests/skills/` · Expected: PASS (SKILL.md 편집의 회귀 확인 포함)
  - Done when: 위 통과 확인 명령이 통과

- [x] T4. doctor 큐레이션·라우터 문구
  - Files: Modify `plugins/nereus/hooks/scripts/lib/plugin-curated.mjs` · Modify `plugins/nereus/hooks/scripts/lib/router.mjs` · Modify `plugins/nereus/skills/doctor/SKILL.md` · Modify `tests/lib/plugin-curated.test.ts` · Test `tests/skills/design-builders-docs.test.ts`
  - Interfaces: Consumes `CURATED`·`curatedConflicts`·`ROUTES`
  - Steps:
    - [ ] 실패 테스트 작성: `tests/skills/design-builders-docs.test.ts` 의 import 블록을 아래 네 줄로 바꾸고, 파일 끝에 테스트 넷을 더한다.
      ```ts
      import { it, expect } from "vitest";
      import fs from "node:fs";
      import { ROUTES } from "../../plugins/nereus/hooks/scripts/lib/router.mjs";
      import { CURATED, curatedConflicts } from "../../plugins/nereus/hooks/scripts/lib/plugin-curated.mjs";
      ```
      ```ts
      it("라우터 문구", () => expect(ROUTES.find((r) => r.skill === "nereus:design")!.why).toContain("taste-skill 은 랜딩일 때만"));
      it("doctor 정본", () => {
        const hits = curatedConflicts([{ name: "taste-skill@taste-skill", version: "2.5.1", enabled: true }, { name: "nereus@nereus", version: "0.33.0", enabled: true }], "global").filter((c: any) => c.kind === "trigger-overlap");
        expect(hits).toHaveLength(1); expect(hits[0].severity).toBe("MEDIUM");
        expect(CURATED.find((c) => c.kind === "trigger-overlap")!.pair).toEqual(["taste-skill", "nereus"]);
      });
      it("doctor 사본 마켓", () => {
        const hits = curatedConflicts([{ name: "taste-skill@copycat", version: "9", enabled: true }, { name: "nereus@nereus", version: "0.33.0", enabled: true }], "global").filter((c: any) => c.kind === "trigger-overlap");
        expect(hits).toHaveLength(1);
      });
      it("doctor description", () => expect(read("plugins/nereus/skills/doctor/SKILL.md").split("\n")[2]).toContain("trigger-overlap"));
      ```
      (`read` 는 T3 에서 정의한 것을 그대로 쓴다.)
    - [ ] 실패 테스트 작성: `tests/lib/plugin-curated.test.ts` 의 `expect(CURATED.length).toBe(2)` 를 `expect(CURATED.length).toBe(3)` 으로 바꾼다.
    - [ ] 실패 확인: Run `npx vitest run tests/skills/design-builders-docs.test.ts tests/lib/plugin-curated.test.ts` · Expected: FAIL
    - [ ] 최소 구현: `CURATED` 배열 끝에 항목을 더한다.
      ```js
      {
        pair: ["taste-skill", "nereus"],
        kind: "trigger-overlap",
        unit: "design-taste-frontend",
        evidence:
          "Leonxlnx/taste-skill 커밋 952435f 의 SKILL.md 9–12행 description 에 landing page·company·product·shop·SaaS 등 사이트를 build·redesign·review 할 때 쓰라고 적혀 있어, description 만으로 앱 화면 요청에도 nereus:design 의 page-kind 분류 없이 매칭될 수 있다(실제 호출은 시험하지 않았다).",
        remedy: "랜딩 작업이 없는 동안은 /plugin 화면에서 taste-skill 을 끄거나 랜딩을 만드는 저장소에만 프로젝트 범위로 설치한다.",
      },
      ```
    - [ ] 최소 구현: `plugin-curated.mjs` 2행 `// 함께 켜져 있으면 같은 일을 두 번 하는(이중 게이트·이중 메모리) 조합을 손으로 적어 둔다.` 을 `// 함께 켜져 있으면 같은 일을 두 번 하거나 같은 요청에 함께 걸리는(이중 게이트·이중 메모리·트리거 겹침) 조합을 손으로 적어 둔다.` 로 바꾼다.
    - [ ] 최소 구현: `router.mjs` 의 nereus:design 항목 `why` 를 `"디자인·UI·UX·미감 (taste-skill 은 랜딩일 때만 — page-kind.mjs)"` 로 바꾼다.
    - [ ] 최소 구현: `plugins/nereus/skills/doctor/SKILL.md` 3행(frontmatter `description`)의 `curated double-gate combinations` 를 `curated double-gate·trigger-overlap combinations` 로 바꾼다.
    - [ ] 통과 확인: Run `npx vitest run tests/skills/ tests/lib/plugin-curated.test.ts tests/hooks/skill-router.test.ts tests/smoke/doctor-rig.test.ts` · Expected: PASS
  - Done when: 위 통과 확인 명령이 통과

- [x] T5. 버전·전체 검증
  - Files: Modify `plugins/nereus/.claude-plugin/plugin.json` · Modify `.claude-plugin/marketplace.json` · Test `tests/skills/design-builders-docs.test.ts`
  - Interfaces: 없음
  - Steps:
    - [ ] 실패 테스트 작성(파일 끝):
      ```ts
      it("버전 일치·상향", () => {
        const v = JSON.parse(read("plugins/nereus/.claude-plugin/plugin.json")).version;
        const m = JSON.parse(read(".claude-plugin/marketplace.json")).plugins.find((p: any) => p.name === "nereus");
        expect(m.version).toBe(v);
        expect(v).not.toBe("0.32.5");
      });
      ```
    - [ ] 실패 확인: Run `npx vitest run tests/skills/design-builders-docs.test.ts` · Expected: FAIL (0.32.5)
    - [ ] 최소 구현: 두 파일의 nereus 버전 `0.32.5` → `0.33.0`
    - [ ] 통과 확인: Run `npm run coverage` · Expected: PASS (전체 테스트 + `vitest.config.ts` 의 lines·functions 80% 임계값)
    - [ ] 스킬 스캔: Run `.github/skillspector/scan-all.sh` · Expected: 종료코드 0. 새 CRITICAL·HIGH 가 나오거나 스캐너 자체가 실패하면 기준 파일(`.github/skillspector/` 아래)을 고치지 않고 멈춰 사용자에게 보고한다.
  - Done when: 위 두 명령이 통과

## Global Constraints
- Node ESM(`.mjs`), 새 의존성 없음, vitest. 런타임 코드는 네트워크를 쓰지 않는다.
- taste-skill 의 코드·자산을 저장소에 복사하지 않는다.
- 기존 파일은 지정한 위치만 바꾼다.
