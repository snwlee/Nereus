# tasks — add-nereus-rea

근거: proposal.md · design.md(정본 — 인터페이스·규칙은 design 을 따른다) · specs/rea-harness/spec.md

기존 실패 기준선(이 호스트 Node v20, 변경 전에도 실패): `tests/hooks/continuation.test.ts`(learn-watch 1건) · `tests/skills/gemini-cli-ask.test.ts`(2건) · `tests/skills/phone-relay.test.ts`(8건) · `tests/skills/phone-ws.test.ts`(2건) — 합계 13건.

- [x] T1. 도구 분류표와 rea 판별 [wave:1]
  - Files: Create `plugins/nereus-rea/scripts/build-tool-table.mjs` · Create `plugins/nereus-rea/lib/rea-7.json`(생성물) · Create `plugins/nereus-rea/lib/rea-tools.mjs` · Test `tests/lib/rea-tools.test.ts` (덤프 요약 `tests/fixtures/rea/tools-7.0.0.json` 은 이미 있음)
  - Interfaces: Produces `buildTable(dump): {rea, tools}` (build-tool-table.mjs, 입력은 `{tools:[{name, keys}]}`) · `classifyKey(tool, key): "target"|"output"|"url"|"endpoint"|"ignore"` · `isReaTool(name)` · `toolEntry(mcpName): {name, runtime, keys}|null` · `reaCommand(command): {kind:"none"|"manage"|"analyze"|"typo", sub?, version?, args:string[]}` · `nodeOk(version)` · `loadSettings({cwd, env, platform, home, readJson}): {enforce}`
  - Steps:
    - [x] 실패 테스트 작성:
      ```ts
      import { describe, it, expect } from "vitest";
      import fs from "node:fs";
      import { buildTable } from "../../plugins/nereus-rea/scripts/build-tool-table.mjs";
      import { classifyKey, isReaTool, toolEntry, reaCommand, nodeOk, loadSettings } from "../../plugins/nereus-rea/lib/rea-tools.mjs";
      const fx = JSON.parse(fs.readFileSync("tests/fixtures/rea/tools-7.0.0.json", "utf8"));
      const table = JSON.parse(fs.readFileSync("plugins/nereus-rea/lib/rea-7.json", "utf8"));
      const PATHISH = /(^|_)(path|paths|dir|directory|root|roots|executable|tarball|url|uri|endpoint|origin|origins)$/;
      const EXPLICIT_IGNORE = new Set(["device_path", "unit_path", "parent_unit_path", "data_uri"]);
      describe("도구 분류표", () => {
        it("생성기 결과와 같다", () => expect(buildTable(fx)).toEqual(table));
        it("모든 도구가 있다", () => { for (const t of fx.tools) expect(table.tools[t.name], t.name).toBeTruthy(); });
        it("경로성 키 전수 분류", () => { for (const t of fx.tools) for (const k of t.keys)
          if (PATHISH.test(k) && !EXPLICIT_IGNORE.has(k) && !k.startsWith("max_")) expect(classifyKey(t.name, k), `${t.name}.${k}`).not.toBe("ignore"); });
        it("도구별 예외", () => { expect(classifyKey("export_evidence_bundle", "path")).toBe("output"); expect(classifyKey("open_binary", "path")).toBe("target");
          expect(classifyKey("extract_artifact", "output_root")).toBe("output"); expect(classifyKey("pull_adb_file", "device_path")).toBe("ignore");
          expect(classifyKey("list_browser_targets", "cdp_endpoint")).toBe("endpoint"); expect(classifyKey("start_gdb_session", "executable")).toBe("target"); });
        it("런타임", () => { for (const n of ["start_frida_session", "list_adb_devices", "capture_browser_scenario", "start_gdb_session", "gdb_console", "execute_rizin_command", "cutter_command", "analyze_web_bundle", "discover_webmcp_tools"]) expect(table.tools[n].runtime, n).toBe(true);
          for (const n of ["open_binary", "inspect_electron_fuses", "inspect_elf_debug_link", "compare_process_captures", "export_evidence_bundle"]) expect(table.tools[n].runtime, n).toBe(false); });
      });
      describe("rea 판별", () => {
        it("MCP 접두", () => { expect(isReaTool("mcp__plugin_rea_rea__open_binary")).toBe(true); expect(isReaTool("mcp__rea__x")).toBe(true); expect(isReaTool("mcp__rea_dev__x")).toBe(true);
          for (const n of ["mcp__realtime__x", "mcp__readwise__x", "mcp__codegraph__x", "Bash"]) expect(isReaTool(n), n).toBe(false); });
        it("표 조회", () => { expect(toolEntry("mcp__rea__open_binary")?.name).toBe("open_binary"); expect(toolEntry("mcp__rea__brand_new_tool")).toBe(null); });
        it("Bash", () => {
          expect(reaCommand("cd /x && npx -y rea-agents@latest analyze-javascript-application /x --json")).toMatchObject({ kind: "analyze", sub: "analyze-javascript-application", version: "latest" });
          expect(reaCommand("timeout 600 npx rea-agents@7 analyze-javascript-application /x")).toMatchObject({ kind: "analyze", version: "7" });
          expect(reaCommand("bash -c 'rea analyze-javascript-application /x'").kind).toBe("analyze");
          expect(reaCommand("npx rea-agents@latest doctor --json").kind).toBe("manage");
          expect(reaCommand("FOO=1 rea --version").kind).toBe("manage");
          expect(reaCommand("npx rea-agent analyze x").kind).toBe("typo");
          expect(reaCommand("rea-video break /x.mp4").kind).toBe("none");
          expect(reaCommand("npx rea-agents analyze-javascript-application /x").version).toBe("latest");
          expect(reaCommand("rea analyze-javascript-application /x").version).toBe(undefined);
          expect(reaCommand("docker run --rm -v /t:/target:ro node:24-slim npx -y rea-agents@7 analyze-javascript-application /target")).toMatchObject({ kind: "analyze", version: "7", args: ["/target"] });
          expect(reaCommand("ls area51 && grep rea x").kind).toBe("none"); });
        it("Node", () => { for (const v of ["v20.20.2", "22.23.3", "25.0.0", "24.22.0"]) expect(nodeOk(v), v).toBe(false);
          for (const v of ["22.23.4", "v24.22.1", "26.12.1", "27.0.0"]) expect(nodeOk(v), v).toBe(true); });
        it("설정", () => { const files: Record<string, any> = { "/u/nereus/config.json": { reaGate: { enforce: "warn" } }, "/p/.nereus/config.json": { reaGate: { enforce: "off" } }, "/q/.nereus/config.json": { reaGate: { enforce: "nope" } } };
          const readJson = (p: string) => files[p.replace(/\\/g, "/")];
          expect(loadSettings({ cwd: "/p", env: { NEREUS_HOME: "/u/nereus" }, platform: "linux", home: "/h", readJson }).enforce).toBe("off");
          expect(loadSettings({ cwd: "/q", env: { NEREUS_HOME: "/u/nereus" }, platform: "linux", home: "/h", readJson }).enforce).toBe("warn");
          expect(loadSettings({ cwd: "/r", env: {}, platform: "linux", home: "/h", readJson: () => undefined }).enforce).toBe("block"); });
      });
      ```
    - [x] 실패 확인: Run `npx vitest run tests/lib/rea-tools.test.ts` · Expected: FAIL (모듈 없음)
    - [x] 최소 구현: design.md "도구 분류표"(기본 규칙·예외·런타임 패턴·정적 예외)를 `build-tool-table.mjs` 에, 표 생성 `node plugins/nereus-rea/scripts/build-tool-table.mjs tests/fixtures/rea/tools-7.0.0.json > plugins/nereus-rea/lib/rea-7.json`. 게이트 3단계 규칙(래퍼·`bash -c` 재판별·관리 명령·비슷한 이름·`@버전`)과 설정 우선순위를 `rea-tools.mjs` 에. `classifyKey` 는 생성기와 같은 규칙 함수를 `rea-tools.mjs` 에 두고 생성기가 그것을 import 한다
    - [x] 통과 확인: Run `npx vitest run tests/lib/rea-tools.test.ts` · Expected: PASS
  - Done when: `rea-tools.test.ts` 전부 통과

- [x] T2. 권한 기록 검증 [wave:1]
  - Files: Create `plugins/nereus-rea/lib/authz.mjs` · Test `tests/lib/rea-authz.test.ts`
  - Interfaces: Produces `validate(record, {now}): {ok, reasons:string[]}` · `inScope(value, {roots, cwd, platform}): boolean` · `originOf(url): string|null` · `isForbiddenPurpose(text): boolean`
  - Steps:
    - [x] 실패 테스트 작성:
      ```ts
      import { describe, it, expect } from "vitest";
      import { validate, inScope, isForbiddenPurpose, originOf } from "../../plugins/nereus-rea/lib/authz.mjs";
      const base = { version: 1, basis: "owned", requester: "me", approver: "me", reference: "self", purpose: "우리 앱 동작 확인",
        mode: "static", targets: [{ path: "/work/app" }], expires: "2027-01-01", recordedAt: "2026-12-02" };
      const now = new Date("2026-12-02T10:00:00Z");
      describe("authz", () => {
        it("본인 소유 자기 승인", () => expect(validate(base, { now }).ok).toBe(true));
        it("licensed 자기 승인(대소문자만 다름) 거절", () => { const r = validate({ ...base, basis: "licensed", approver: " ME " }, { now }); expect(r.ok).toBe(false); expect(r.reasons.join()).toMatch(/승인자/); });
        it("필수 누락", () => { const { reference, ...rest } = base; expect(validate(rest, { now }).ok).toBe(false); });
        it("만료 당일 유효, 다음 날 무효", () => { expect(validate({ ...base, expires: "2026-12-02" }, { now }).ok).toBe(true);
          expect(validate({ ...base, expires: "2026-12-01" }, { now }).ok).toBe(false); });
        it("366일 상한", () => expect(validate({ ...base, expires: "2028-01-01" }, { now }).ok).toBe(false));
        it("금지 목적", () => { expect(isForbiddenPurpose("라이선스 체크 우회")).toBe(true); expect(isForbiddenPurpose("keygen 만들기")).toBe(true);
          expect(isForbiddenPurpose("DRM bypass")).toBe(true); expect(isForbiddenPurpose("우리 앱 안티치트 점검")).toBe(false);
          expect(isForbiddenPurpose("라이선스 표기 확인")).toBe(false); expect(isForbiddenPurpose("인증 흐름 이해")).toBe(false); });
        it("범위", () => { const o = { roots: ["/work/app"], cwd: "/work", platform: "linux" };
          expect(inScope("/work/app/a.bin", o)).toBe(true); expect(inScope("app/a.bin", o)).toBe(true);
          expect(inScope("/work/app/../../etc/passwd", o)).toBe(false); expect(inScope("/work/app2/x", o)).toBe(false);
          expect(inScope("C:\\Work\\App\\a.exe", { roots: ["c:\\work\\app"], cwd: "c:\\", platform: "win32" })).toBe(true); });
        it("오리진", () => { expect(originOf("https://a.example/x?y")).toBe("https://a.example"); expect(originOf("http://a.example:8080/")).toBe("http://a.example:8080");
          expect(originOf("file:///etc/passwd")).toBe(null); expect(originOf("data:text/html,x")).toBe(null); });
      });
      ```
    - [x] 실패 확인: Run `npx vitest run tests/lib/rea-authz.test.ts` · Expected: FAIL
    - [x] 최소 구현: design.md "권한 기록 검증" 규칙과 금지 목적 패턴, `inScope` 는 플랫폼별 `path` 모듈(`path.posix`/`path.win32`)로 resolve 후 구분자 경계 비교
    - [x] 통과 확인: Run `npx vitest run tests/lib/rea-authz.test.ts` · Expected: PASS
  - Done when: `rea-authz.test.ts` 전부 통과

- [x] T3. 동등성 체크리스트 [wave:1]
  - Files: Create `plugins/nereus-rea/lib/parity.mjs` · Test `tests/lib/rea-parity.test.ts`
  - Interfaces: Produces `hashItems(items): string` · `score(items, review): number|null` · `verdict({items, reviews, signature}): {done, score, stalled, needsHuman:string[], reasons:string[]}`
  - Steps:
    - [x] 실패 테스트 작성:
      ```ts
      import { describe, it, expect } from "vitest";
      import { verdict, hashItems, score } from "../../plugins/nereus-rea/lib/parity.mjs";
      const items = [{ id: "a", tier: "must" }, { id: "b", tier: "must" }, { id: "c", tier: "should" }];
      const sig = { by: "me", at: "2026-12-02", itemsHash: hashItems(items) };
      const P = { status: "pass", evidence: "npm test -- a (exit 0)" };
      const pass = { at: "t", results: { a: P, b: P, c: { status: "fail" } } };
      const half = { at: "t", results: { a: P } };
      describe("parity", () => {
        it("빠진 필수는 fail", () => expect(score(items, half)).toBe(0.5));
        it("필수 0개는 null", () => expect(score([{ id: "c", tier: "should" }], pass)).toBe(null));
        it("근거 없는 pass 는 fail", () => expect(score(items, { at: "t", results: { a: { status: "pass" }, b: P } })).toBe(0.5));
        it("한 번은 부족", () => expect(verdict({ items, reviews: [half, pass], signature: sig }).done).toBe(false));
        it("두 번 연속", () => expect(verdict({ items, reviews: [pass, pass], signature: sig }).done).toBe(true));
        it("서명 없음", () => expect(verdict({ items, reviews: [pass, pass] }).done).toBe(false));
        it("서명 뒤 변경", () => expect(verdict({ items: items.slice(1), reviews: [pass, pass], signature: sig }).done).toBe(false));
        it("검증 불가는 사람에게", () => { const v = verdict({ items, reviews: [pass, { at: "t", results: { a: P, b: { status: "untestable" } } }], signature: sig });
          expect(v.done).toBe(false); expect(v.needsHuman).toEqual(["b"]); });
        it("정체", () => { const up = { at: "t", results: { a: P, b: P } };
          expect(verdict({ items, reviews: [half, up, half], signature: sig }).stalled).toBe(true);
          expect(verdict({ items, reviews: [half, half, up], signature: sig }).stalled).toBe(false);
          expect(verdict({ items, reviews: [half, half], signature: sig }).stalled).toBe(false); });
      });
      ```
    - [x] 실패 확인: Run `npx vitest run tests/lib/rea-parity.test.ts` · Expected: FAIL
    - [x] 최소 구현: design.md "동등성 체크리스트" 규칙(키 정렬 JSON sha256, `node:crypto`)
    - [x] 통과 확인: Run `npx vitest run tests/lib/rea-parity.test.ts` · Expected: PASS
  - Done when: `rea-parity.test.ts` 전부 통과

- [x] T4. 권한 게이트 훅
  - Files: Create `plugins/nereus-rea/hooks/hooks.json` · Create `plugins/nereus-rea/hooks/scripts/rea-gate.mjs` · Test `tests/hooks/rea-gate.test.ts`
  - Interfaces: Consumes T1·T2 · Produces `reaGate(input, {record, recordError, settings, cwd, now, pluginRoot}): {block, reason}` · `readRecord(cwd): {record, recordError}` — 진입점은 `if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href)` 형태, lib 는 동적 import
  - Steps:
    - [x] 실패 테스트 작성:
      ```ts
      import { describe, it, expect } from "vitest";
      import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process";
      import { reaGate } from "../../plugins/nereus-rea/hooks/scripts/rea-gate.mjs";
      const now = new Date("2026-12-02T10:00:00Z"); const cwd = "/p"; const settings = { enforce: "block" };
      const rec = { version: 1, basis: "owned", requester: "me", approver: "me", reference: "self", purpose: "확인", mode: "static",
        targets: [{ path: "/work/app" }, { url: "https://a.example" }], expires: "2027-01-01", recordedAt: "2026-12-02" };
      const g = (tool_name: string, tool_input: any, o: any = {}) => reaGate({ tool_name, tool_input }, { record: rec, settings, cwd, now, ...o });
      describe("rea-gate", () => {
        it("기록 없이 차단 + 안내", () => { const r = g("mcp__plugin_rea_rea__open_binary", { path: "/work/app/a" }, { record: null }); expect(r.block).toBe(true); expect(r.reason).toMatch(/authz init/); });
        it("깨진 기록 차단", () => expect(g("mcp__rea__open_binary", { path: "/work/app/a" }, { record: null, recordError: "bad json" }).block).toBe(true));
        it("관리 명령 통과", () => expect(g("Bash", { command: "npx rea-agents@latest doctor --json" }, { record: null }).block).toBe(false));
        it("공식 분석 형태 차단", () => expect(g("Bash", { command: "cd /x && npx -y rea-agents@latest analyze-javascript-application /x" }, { record: null }).block).toBe(true));
        it("대상 안 통과", () => expect(g("mcp__rea__open_binary", { path: "/work/app/a" }).block).toBe(false));
        it("대상 밖 차단", () => expect(g("mcp__rea__open_binary", { path: "/work/app/../../etc/passwd" }).block).toBe(true));
        it("기본 출력 통과", () => expect(g("mcp__rea__reset_investigation", { save_path: "/p/.nereus/rea/out/b.json" }).block).toBe(false));
        it("정적 기록으로 런타임 차단", () => expect(g("mcp__rea__start_frida_session", {}).block).toBe(true));
        it("다른 오리진 차단", () => expect(g("mcp__rea__capture_browser_scenario", { start_url: "https://b.example/x" }, { record: { ...rec, mode: "runtime" } }).block).toBe(true));
        it("기록 직접 쓰기 차단", () => expect(g("Write", { file_path: "/p/.nereus/rea/authorization.json", content: "{}" }, { record: null }).block).toBe(true));
        it("init 실행 차단", () => expect(g("Bash", { command: "node plugins/nereus-rea/lib/cli.mjs authz init --basis owned" }, { record: null }).block).toBe(true));
        it("reaGate 설정 변경 차단", () => expect(g("Edit", { file_path: "/p/.nereus/config.json", new_string: '"reaGate": {"enforce": "off"}' }, { record: null }).block).toBe(true));
        it("warn 은 통과하고 이유를 낸다", () => { const r = g("mcp__rea__open_binary", {}, { record: null, settings: { enforce: "warn" } }); expect(r.block).toBe(false); expect(r.reason).toBeTruthy(); });
        it("무관 도구 통과", () => expect(g("Read", { file_path: "/etc/passwd" }, { record: null }).block).toBe(false));
        it("차단 문구 첫 문장", () => expect(g("mcp__rea__open_binary", {}, { record: null }).reason).toMatch(/^\[nereus-rea\] 사람의 권한 기록이 필요한 정책 차단/));
        it("realtime 서버 통과", () => expect(g("mcp__realtime__send", { url: "https://x" }, { record: null }).block).toBe(false));
        it("rea-video 통과", () => expect(g("Bash", { command: "rea-video break /x.mp4" }, { record: null }).block).toBe(false));
        it("정적 기록으로 gdb 차단", () => expect(g("mcp__rea__start_gdb_session", { executable: "/work/app/a" }).block).toBe(true));
        it("근거 내보내기 기본 위치 통과", () => expect(g("mcp__rea__export_evidence_bundle", { path: "/p/.nereus/rea/out/b.json" }).block).toBe(false));
        it("추출 위치 밖 차단", () => expect(g("mcp__rea__extract_artifact", { output_root: "/tmp/x" }).block).toBe(true));
        it("표에 없는 도구 차단", () => expect(g("mcp__rea__brand_new_tool", {}).reason).toMatch(/probe-tools/));
        it("file URL 차단", () => expect(g("mcp__rea__capture_browser_scenario", { start_url: "file:///etc/passwd" }, { record: { ...rec, mode: "runtime" } }).block).toBe(true));
        it("CLI @latest 차단", () => expect(g("Bash", { command: "npx -y rea-agents@latest analyze-javascript-application /work/app" }).reason).toMatch(/rea-agents@7/));
        it("CLI 대상 밖 인자 차단", () => expect(g("Bash", { command: "npx rea-agents@7 analyze-javascript-application /etc" }).block).toBe(true));
        it("CLI 대상 안 통과", () => expect(g("Bash", { command: "npx rea-agents@7 analyze-javascript-application /work/app --json" }).block).toBe(false));
        it("보호 쓰기는 off 에서도 차단", () => expect(g("Write", { file_path: "/p/.nereus/rea/parity.signature.json", content: "{}" }, { settings: { enforce: "off" } }).block).toBe(true));
        it("유니코드 이스케이프 설정 변경 차단", () => expect(g("Edit", { file_path: "/p/.nereus/config.json", new_string: '"rea\\u0047ate": {"enforce": "off"}' }, { record: null }).block).toBe(true));
        it("플러그인 소스의 단어는 통과", () => expect(g("Write", { file_path: "/dev/Nereus/plugins/nereus-rea/hooks/scripts/rea-gate.mjs", content: "export function reaGate() {}" }, { record: null, pluginRoot: "/home/u/.claude/plugins/cache/nereus/nereus-rea/0.1.0" }).block).toBe(false));
        it("설치본 수정 차단", () => expect(g("Edit", { file_path: "/home/u/.claude/plugins/cache/nereus/nereus-rea/0.1.0/hooks/hooks.json", new_string: "{}" }, { record: null, pluginRoot: "/home/u/.claude/plugins/cache/nereus/nereus-rea/0.1.0" }).block).toBe(true));
        it("기록 읽기 통과", () => expect(g("Bash", { command: "cat .nereus/rea/authorization.json" }, { record: null }).block).toBe(false));
        it("기록 덮어쓰기 차단", () => expect(g("Bash", { command: "cp x.json .nereus/rea/auth*" }, { record: null }).block).toBe(true));
        it("parity.json 쓰기는 통과", () => expect(g("Bash", { command: "node -e 1 > .nereus/rea/parity.json" }, { record: null }).block).toBe(false));
        it("프로세스: 기록 없으면 2, 깨진 stdin 은 0", () => {
          const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rea-gate-"));
          const run = (stdin: string) => spawnSync(process.execPath, ["plugins/nereus-rea/hooks/scripts/rea-gate.mjs"], { input: stdin, encoding: "utf8", env: { ...process.env, NEREUS_HOME: dir } }).status;
          expect(run(JSON.stringify({ tool_name: "mcp__rea__open_binary", tool_input: { path: dir }, cwd: dir }))).toBe(2);
          expect(run("not json")).toBe(0); });
      });
      ```
    - [x] 실패 확인: Run `npx vitest run tests/hooks/rea-gate.test.ts` · Expected: FAIL
    - [x] 최소 구현: design.md "게이트" 1~7단계와 실패 처리. hooks.json:
      ```json
      { "description": "nereus-rea 권한 게이트", "hooks": { "PreToolUse": [ { "matcher": "Bash|Write|Edit|MultiEdit|NotebookEdit|mcp__.*",
        "hooks": [ { "type": "command", "command": "node \"${CLAUDE_PLUGIN_ROOT}/hooks/scripts/rea-gate.mjs\"", "timeout": 10 } ] } ] } }
      ```
    - [x] 통과 확인: Run `npx vitest run tests/hooks/rea-gate.test.ts` · Expected: PASS
  - Done when: `rea-gate.test.ts` 전부 통과

- [x] T5. CLI
  - Files: Create `plugins/nereus-rea/lib/cli.mjs` · Test `tests/lib/rea-cli.test.ts`
  - Interfaces: Consumes T1·T2·T3 · Produces design.md "CLI" 표의 명령 다섯 개
  - Steps:
    - [x] 실패 테스트 작성:
      ```ts
      import { describe, it, expect } from "vitest";
      import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process";
      const run = (...a: string[]) => spawnSync(process.execPath, ["plugins/nereus-rea/lib/cli.mjs", ...a], { encoding: "utf8" });
      describe("rea cli", () => {
        it("init → check", () => { const root = fs.mkdtempSync(path.join(os.tmpdir(), "rea-cli-")); fs.writeFileSync(path.join(root, "a.bin"), "x");
          const i = run("authz", "init", "--root", root, "--basis", "owned", "--requester", "me", "--approver", "me", "--reference", "self",
            "--purpose", "확인", "--mode", "static", "--target", path.join(root, "a.bin"), "--expires", "2099-01-01");
          expect(i.status, i.stderr).toBe(1); // 366일 초과
          const ok = run("authz", "init", "--root", root, "--basis", "owned", "--requester", "me", "--approver", "me", "--reference", "self",
            "--purpose", "확인", "--mode", "static", "--target", path.join(root, "a.bin"), "--expires", new Date(Date.now() + 864e5 * 30).toISOString().slice(0, 10));
          expect(ok.status, ok.stderr).toBe(0);
          const rec = JSON.parse(fs.readFileSync(path.join(root, ".nereus/rea/authorization.json"), "utf8"));
          expect(rec.targets[0].sha256).toMatch(/^[0-9a-f]{64}$/); expect(rec.recordedAt).toBe(new Date().toISOString().slice(0, 10));
          expect(fs.readFileSync(path.join(root, ".nereus/rea/.gitignore"), "utf8")).toMatch(/^\*/m);
          expect(run("authz", "check", "--root", root).status).toBe(0);
          expect(run("authz", "init", "--root", root, "--basis", "owned").status).toBe(1); });
        it("디렉터리 대상은 kind dir, 없는 경로는 1", () => { const root = fs.mkdtempSync(path.join(os.tmpdir(), "rea-cli-"));
          const exp = new Date(Date.now() + 864e5 * 30).toISOString().slice(0, 10);
          const base = ["authz", "init", "--root", root, "--basis", "owned", "--requester", "me", "--approver", "me", "--reference", "self", "--purpose", "확인", "--mode", "static", "--expires", exp];
          expect(run(...base, "--target", path.join(root, "nope")).status).toBe(1);
          expect(run(...base, "--target", root).status).toBe(0);
          expect(JSON.parse(fs.readFileSync(path.join(root, ".nereus/rea/authorization.json"), "utf8")).targets[0].kind).toBe("dir"); });
        it("parity", () => { const root = fs.mkdtempSync(path.join(os.tmpdir(), "rea-cli-"));
          expect(run("parity", "verdict", "--root", root).status).toBe(1);
          expect(run("parity", "sign", "--by", "me", "--root", root).status).toBe(1);
          fs.mkdirSync(path.join(root, ".nereus/rea"), { recursive: true });
          const P = { status: "pass", evidence: "ok" };
          fs.writeFileSync(path.join(root, ".nereus/rea/parity.json"), JSON.stringify({ items: [{ id: "a", tier: "must" }], reviews: [{ at: "2026-12-02T01:00:00Z", results: { a: P } }, { at: "2026-12-02T02:00:00Z", results: { a: P } }] }));
          expect(run("parity", "sign", "--by", "me", "--root", root).status).toBe(0);
          expect(JSON.parse(run("parity", "verdict", "--root", root).stdout).done).toBe(true); });
        it("필수 누락은 1", () => expect(run("authz", "init", "--root", os.tmpdir(), "--basis", "owned").status).toBe(1));
        it("기록 없음 check 는 1", () => expect(run("authz", "check", "--root", "/nonexistent-rea").status).toBe(1));
        it("node", () => { const r = run("node"); expect(JSON.parse(r.stdout).required).toMatch(/22\.23\.4/); });
      });
      ```
    - [x] 실패 확인: Run `npx vitest run tests/lib/rea-cli.test.ts` · Expected: FAIL
    - [x] 최소 구현: 인자 파싱(`node:util` parseArgs), 기록 쓰기 전 `validate`, 대상 파일 sha256(`node:crypto` 스트림), 기존 기록은 `--force` 없이 덮지 않음
    - [x] 통과 확인: Run `npx vitest run tests/lib/rea-cli.test.ts` · Expected: PASS
  - Done when: `rea-cli.test.ts` 전부 통과

- [x] T6. 매니페스트·등재·확장 선언
  - Files: Create `plugins/nereus-rea/.claude-plugin/plugin.json` · Create `plugins/nereus-rea/nereus-extension.json` · Modify `.claude-plugin/marketplace.json` · Test `tests/smoke/rea-wiring.test.ts`
  - Interfaces: Produces 라우트 `{skill:"nereus-rea:rea", why, re}` · 동반 `{id:"rea@rea", marketplace:"morluto/rea", label:"rea (공식 엔진 — MCP·공식 스킬)", scope:"user", why}`
  - Steps:
    - [x] 실패 테스트 작성:
      ```ts
      import { describe, it, expect } from "vitest";
      import fs from "node:fs"; import path from "node:path";
      const ROOT = "plugins/nereus-rea";
      const ext = () => JSON.parse(fs.readFileSync(`${ROOT}/nereus-extension.json`, "utf8"));
      const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
      describe("nereus-rea 배선", () => {
        it("등재·버전 일치", () => { const mp = JSON.parse(fs.readFileSync(".claude-plugin/marketplace.json", "utf8"));
          const e = mp.plugins.find((p: any) => p.name === "nereus-rea"); const pj = JSON.parse(fs.readFileSync(`${ROOT}/.claude-plugin/plugin.json`, "utf8"));
          expect(e.version).toBe(pj.version); expect(e.source).toBe("./plugins/nereus-rea"); });
        it("공식 엔진 동반", () => expect(ext().companions.find((c: any) => c.id === "rea@rea").marketplace).toBe("morluto/rea"));
        it("라우트", () => { const re = new RegExp(ext().routes[0].re, "i");
          for (const w of ["분석", "역", "리버스", "rea-video 영상 만들어"]) expect(re.test(w), w).toBe(false);
          for (const w of ["이 앱 리버스 엔지니어링 해줘", "apk 디컴파일", "REA 로 뜯어봐", "역공학으로 기능 분석"]) expect(re.test(w), w).toBe(true); });
        it("플러그인 밖 import 금지", () => { const SPEC = /(?:^|\s)(?:import\s[^;]*?from\s*|import\s*\(\s*|require\s*\(\s*)["'`]([^"'`]+)["'`]/g;
          for (const f of walk(ROOT).filter((x) => x.endsWith(".mjs"))) for (const m of fs.readFileSync(f, "utf8").matchAll(SPEC)) {
            expect(path.resolve(path.dirname(f), m[1]).startsWith(path.resolve(ROOT)) || !m[1].startsWith("."), `${f} → ${m[1]}`).toBe(true);
            expect(m[1], `${f} → ${m[1]}`).not.toMatch(/nereus-(game|ads|l10n|3d)|nereus\/hooks/); } });
      });
      ```
    - [x] 실패 확인: Run `npx vitest run tests/smoke/rea-wiring.test.ts` · Expected: FAIL
    - [x] 최소 구현: plugin.json 은 `plugins/nereus-l10n/.claude-plugin/plugin.json` 과 같은 필드(author·homepage·repository·license MIT)에 name nereus-rea, version 0.1.0, description "리버스 엔지니어링 하네스: 공식 rea 엔진 위에 권한 게이트·rea 밖 대상 분기·재구현 동등성 판정", keywords [reverse-engineering, rea, decompile, authorization]. marketplace 항목은 nereus-l10n 항목 형식(name·source·version·description). 라우트 why "배포 산출물을 읽는 도구가 하네스에 없고 남의 산출물에는 권한 확인이 필요하다", 동반 why "엔진·공식 스킬·MCP 274개 도구를 위임한다 — 복제하면 버전마다 낡는다". 라우트 정규식 `리버스\s?엔지니어|역공학|역분석|리버싱|디컴파일|decompil|disassembl|reverse[\s-]?engineer|\brea\b(?![-\s]?video)|바이너리\s?분석|apk\s?(분석|디컴파일)|ghidra|\bida\s?pro\b|frida|jadx`
    - [x] 통과 확인: Run `npx vitest run tests/smoke/rea-wiring.test.ts` · Expected: PASS
  - Done when: `rea-wiring.test.ts` 전부 통과 (스킬 존재 검사는 T7 에서 추가)

- [x] T7. 스킬 문서와 참고 자료
  - Files: Create `plugins/nereus-rea/skills/rea/SKILL.md` · Create `plugins/nereus-rea/skills/rea/references/{coverage,reconstruct,safety}.md` · Create `plugins/nereus-rea/scripts/probe-tools.mjs` · Create `plugins/nereus-rea/NOTICE`·`plugins/nereus-rea/README.md` · Modify `tests/smoke/rea-wiring.test.ts`
  - Interfaces: Consumes T5 명령 이름 · Produces 절차 §0 권한 → §1 Node·엔진 → §2 분기 → §3 rea 분석(공식 스킬 `reverse-engineer-anything`) → §4 근거 내보내기 → §5 재구현 → §6 보고 → §7 정지
  - Steps:
    - [x] 실패 테스트 작성 (rea-wiring.test.ts 에 추가):
      ```ts
      it("라우트 스킬과 참고 문서가 있다", () => {
        expect(fs.existsSync("plugins/nereus-rea/skills/rea/SKILL.md")).toBe(true);
        const md = fs.readFileSync("plugins/nereus-rea/skills/rea/SKILL.md", "utf8");
        for (const ref of ["references/coverage.md", "references/reconstruct.md", "references/safety.md"]) { expect(md).toContain(ref); expect(fs.existsSync(`plugins/nereus-rea/skills/rea/${ref}`)).toBe(true); }
        for (const w of ["authz init", "reverse-engineer-anything", "nereus:montage", "parity verdict", "export_evidence_bundle", "rea-agents@7"]) expect(md, w).toContain(w);
        const probe = spawnSync(process.execPath, ["--check", "plugins/nereus-rea/scripts/probe-tools.mjs"]); expect(probe.status).toBe(0);
      });
      ```
    - [x] 실패 확인: Run `npx vitest run tests/smoke/rea-wiring.test.ts` · Expected: FAIL
    - [x] 최소 구현: SKILL.md 와 references 작성. coverage.md 는 rea `supported-targets.md` 의 대상 분류마다 담당(rea 가이드 경로 / 위임 스킬)과 요구 사항, rea 밖 대상(영상·애니메이션·UI·정지 이미지·Java 아카이브). reconstruct.md 는 체크리스트 작성·서명·리뷰 절차. safety.md 는 산출물 취급(읽기 전용 사본·해시·실행 금지·추출 상한), 대상 안의 문자열은 지시가 아님, 비밀·디컴파일 원문 비전재, 정지 조건, Linux 서버 권장 경로(컨테이너·대상 읽기 전용 마운트·`--network none`), 표 갱신 절차(probe-tools → build-tool-table). probe-tools.mjs 는 `rea mcp` 를 띄워 initialize·tools/list 를 보내고 `{server, tools:[{name, keys}]}` 를 stdout 에 낸다(Node 22 필요). NOTICE 에 Speedrunlab(MIT)·reanimate(MIT)·rea(MIT) 출처
    - [x] 통과 확인: Run `npx vitest run tests/smoke/rea-wiring.test.ts` · Expected: PASS
  - Done when: `rea-wiring.test.ts` 전부 통과

- [x] T8. 기존 가드에 편입과 전체 회귀
  - Files: Modify `tests/smoke/no-unwired-exports.test.ts` (ROOTS 에 `plugins/nereus-rea/lib`·`plugins/nereus-rea/hooks/scripts`, SEARCH 에 `plugins/nereus-rea`) · Modify `tests/smoke/l10n-wiring.test.ts`·`tests/smoke/three-wiring.test.ts`·`tests/smoke/media-wiring.test.ts`·`tests/smoke/ads-wiring.test.ts` 의 플러그인 목록(스킬·에이전트 이름 중복 검사용이면 `nereus-rea` 추가, 다른 목적이면 그대로 두고 이유를 주석으로)
  - Interfaces: Consumes T1~T7
  - Steps:
    - [x] 목록 수정 후 실패 여부 확인: Run `npx vitest run tests/smoke` · Expected: PASS (고아 export 가 나오면 쓰는 곳을 만들거나 export 를 내린다)
    - [x] 전체: Run `npx vitest run` · Expected: 실패는 기준선 13건뿐
  - Done when: `npx vitest run` 의 실패가 위 기준선 4파일 13건과 정확히 같음

## Global Constraints

- 플러그인 런타임은 Node 표준 라이브러리만. 외부 npm 의존성 추가 금지.
- 이 호스트 Node v20 에서 테스트가 돌아야 한다 — Node 22 전용 API 를 쓰지 않는다.
- 테스트 위치 `tests/lib`·`tests/hooks`·`tests/smoke`, 러너 vitest.
- 플러그인 밖 import 금지(플러그인 안 상대 import 는 허용). 훅은 Node 스크립트.
- 원격 스크립트 파이프 설치 안내 금지. 공식 출처(`morluto/rea`, npm `rea-agents`)만.
- 커밋·push 는 사용자 요청 시에만.
