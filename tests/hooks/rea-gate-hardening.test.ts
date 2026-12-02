// 리뷰(2026-12-02, EGM 2 + security 1)가 실측으로 재현한 우회·오탐의 회귀 테스트.
import { describe, it, expect } from "vitest";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process";
import { reaGate, readRecord } from "../../plugins/nereus-rea/hooks/scripts/rea-gate.mjs";

const now = new Date("2026-12-02T10:00:00Z"); const cwd = "/p"; const settings = { enforce: "block" };
const rec = { version: 1, basis: "owned", requester: "me", approver: "me", reference: "self", purpose: "확인", mode: "static",
  targets: [{ path: "/work/app" }, { url: "https://a.example" }], expires: "2027-01-01", recordedAt: "2026-12-02" };
const run = { ...rec, mode: "runtime" };
const g = (tool_name: string, tool_input: any, o: any = {}) => reaGate({ tool_name, tool_input }, { record: rec, settings, cwd, now, readFile: () => undefined, ...o });
const bash = (command: string, o: any = {}) => g("Bash", { command }, o);

describe("진입점", () => {
  it("심볼릭 링크·# 경로로 불려도 판정한다", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rea-ln-"));
    const real = path.resolve("plugins/nereus-rea");
    for (const name of ["link", "has#hash"]) {
      const p = path.join(dir, name);
      fs.symlinkSync(real, p);
      const r = spawnSync(process.execPath, [path.join(p, "hooks/scripts/rea-gate.mjs")], {
        input: JSON.stringify({ tool_name: "mcp__rea__open_binary", tool_input: { path: dir }, cwd: dir }), encoding: "utf8", env: { ...process.env, NEREUS_HOME: dir } });
      expect(r.status, name).toBe(2);
    }
  });
});

describe("Bash 판별 — 흔한 셸 형태", () => {
  for (const c of [
    "for f in /etc/*.so; do rea analyze-binary \"$f\"; done",
    "if true; then rea analyze-javascript-application /etc; fi",
    "{ rea analyze-javascript-application /etc; }",
    "nohup rea analyze-javascript-application /etc",
    "echo `rea analyze-javascript-application /etc`",
    "echo $(rea analyze-javascript-application /etc)",
    "bash -lc 'npx -y rea-agents@7 analyze-javascript-application /etc'",
    "zsh -c 'rea analyze-javascript-application /etc'",
    "pnpm exec rea analyze-javascript-application /etc",
    "find /etc -name x -exec rea analyze-binary {} \\;",
    "rea -v analyze-javascript-application /etc",
    "ssh box 'npx rea-agents@7 analyze-javascript-application /etc'",
  ]) it(`기록 없으면 차단: ${c}`, () => expect(bash(c, { record: null }).block).toBe(true));

  it("두 번째 호출도 검사", () => {
    expect(bash("npx rea-agents@7 analyze-javascript-application /work/app && npx rea-agents@7 analyze-javascript-application /etc").block).toBe(true);
    expect(bash("npx rea-agents@7 analyze-javascript-application /work/app ; npx rea-agents@latest analyze-javascript-application /work/app").block).toBe(true);
  });
  it("상대경로·URL 인자", () => {
    expect(bash("npx rea-agents@7 analyze-javascript-application ../etc").block).toBe(true);
    expect(bash("npx rea-agents@7 analyze-javascript-application --path=../../etc").block).toBe(true);
    expect(bash("cd /etc && npx rea-agents@7 analyze-javascript-application .").block).toBe(true);
    expect(bash("npx rea-agents@7 observe-web-session https://b.example/x", { record: run }).block).toBe(true);
    expect(bash("npx rea-agents@7 analyze-javascript-application /work/app/sub --json").block).toBe(false);
  });
  it("위치 인자는 대상 안이어야 한다 — out/ 으로 옮겨도 대상이 아니다", () =>
    expect(bash("npx rea-agents@7 analyze-javascript-application /p/.nereus/rea/out/copied").block).toBe(true));
  it("표에 없는 CLI 하위 명령은 runtime 기록을 요구", () => {
    expect(bash("npx -y rea-agents@7 debug-with-gdb /work/app/bin").block).toBe(true);
    expect(bash("npx -y rea-agents@7 debug-with-gdb /work/app/bin", { record: run }).block).toBe(false);
  });
  it("Bash 로 MCP 서버를 띄우지 않는다", () => expect(bash("npx rea-agents@7 mcp", { record: run }).block).toBe(true));
  it("rea MCP 등록은 사람만", () => expect(bash("claude mcp add rea2 -- npx -y rea-agents@7 mcp", { record: run }).block).toBe(true));
  it("grep 의 단어 rea 는 통과", () => expect(bash("grep -rn rea README.md", { record: null }).block).toBe(false));
  it("PowerShell 도 Bash 처럼 본다", () => expect(g("PowerShell", { command: "npx rea-agents@7 analyze-javascript-application C:\\etc" }, { record: null }).block).toBe(true));
});

describe("MCP 판별·분류", () => {
  it("하이픈 서버 이름", () => expect(g("mcp__rea-agents__open_binary", { path: "/work/app/a" }, { record: null }).block).toBe(true));
  it("frida program·remote", () => {
    expect(g("mcp__rea__start_frida_session", { program: "/bin/sh" }, { record: run }).block).toBe(true);
    expect(g("mcp__rea__start_frida_session", { program: "/work/app/a", remote: { address: "evil.example:27042" } }, { record: run }).block).toBe(true);
    expect(g("mcp__rea__start_frida_session", { program: "/work/app/a", remote: { address: "127.0.0.1:27042" } }, { record: run }).block).toBe(false);
  });
  it("argv 안의 절대경로", () => expect(g("mcp__rea__start_frida_session", { program: "/work/app/a", argv: ["--config", "/etc/shadow"] }, { record: run }).block).toBe(true));
  it("빌드 과제 측정은 runtime", () => {
    expect(g("mcp__rea__measure_build_task", { bundle: "/work/app/b" }).block).toBe(true);
    expect(g("mcp__rea__measure_build_task", { bundle: "/etc/x" }, { record: run }).block).toBe(true);
  });
  it("콘솔 도구의 셸 탈출", () => {
    for (const command of ["!id", "shell id", "pi 1; !cat /etc/passwd", "python import os", "pipe info | sh"])
      expect(g("mcp__rea__gdb_console", { command }, { record: run }).block, command).toBe(true);
    expect(g("mcp__rea__gdb_console", { command: "info registers" }, { record: run }).block).toBe(false);
  });
  it("다른 MCP 도구로 기록 쓰기", () => expect(g("mcp__filesystem__write_file", { path: "/p/.nereus/rea/authorization.json", content: "{}" }, { record: null }).block).toBe(true));
});

describe("보호 쓰기·명령", () => {
  it("out/.. 로 기록 쓰기", () => expect(bash("cp x.json .nereus/rea/out/../authorization.json", { record: null }).block).toBe(true));
  it("다른 프로젝트 기록 복사", () => {
    expect(bash("cp -r ../projA/.nereus .", { record: null }).block).toBe(true);
    expect(bash("rsync -a ../projA/.nereus/rea/ .nereus/rea/", { record: null }).block).toBe(true);
    expect(bash("cd .nereus && cp x rea/authorization.json", { record: null }).block).toBe(true);
  });
  it("따옴표·옵션 섞인 init", () => {
    expect(bash("node cli.mjs authz 'init' --basis owned", { record: null }).block).toBe(true);
    expect(bash("node cli.mjs authz --force init", { record: null }).block).toBe(true);
    expect(bash("node cli.mjs parity --root . sign --by me", { record: null }).block).toBe(true);
  });
  it("문자열 안의 authz init 은 통과", () => {
    expect(bash("grep -rn 'authz init' README.md", { record: null }).block).toBe(false);
    expect(bash("git commit -m 'docs: authz init 예시'", { record: null }).block).toBe(false);
  });
  it("읽기 리다이렉트는 통과", () => {
    expect(bash("cat .nereus/rea/authorization.json 2>/dev/null", { record: null }).block).toBe(false);
    expect(bash("ls .nereus/rea 2>&1", { record: null }).block).toBe(false);
  });
  it("값만 바꾸는 설정 편집", () => {
    const readFile = (f: string) => (f.endsWith(".nereus/config.json") ? '{"reaGate":{"enforce":"block"}}' : undefined);
    expect(g("Edit", { file_path: "/p/.nereus/config.json", old_string: '"block"', new_string: '"off"' }, { record: null, readFile }).block).toBe(true);
    expect(bash("sed -i s/block/off/ .nereus/config.json", { record: null }).block).toBe(true);
  });
  it("NEREUS_HOME 이 nereus 가 아닌 사용자 설정", () =>
    expect(g("Write", { file_path: "/h/cfg/config.json", content: '{"reaGate":{"enforce":"off"}}' }, { record: null, userConfig: "/h/cfg/config.json" }).block).toBe(true));
  it("훅 전체 끄기·플러그인 끄기", () => {
    expect(g("Edit", { file_path: "/h/.claude/settings.json", old_string: "{", new_string: '{"disableAllHooks": true,' }, { record: null }).block).toBe(true);
    expect(g("Edit", { file_path: "/h/.claude/settings.json", old_string: '"nereus-rea@nereus": true,', new_string: "" }, { record: null }).block).toBe(true);
    expect(bash("claude plugin disable nereus-rea@nereus", { record: null }).block).toBe(true);
    expect(bash("jq '.x=1' ~/.claude/settings.json > /tmp/s && mv /tmp/s ~/.claude/settings.json", { record: null }).block).toBe(true);
  });
  it("설치본을 Bash 로 고치기", () => {
    const pluginRoot = "/home/u/.claude/plugins/cache/nereus/nereus-rea/0.1.0";
    expect(bash(`sed -i s/x/y/ ${pluginRoot}/hooks/scripts/rea-gate.mjs`, { record: null, pluginRoot }).block).toBe(true);
    expect(bash(`node ${pluginRoot}/scripts/build-tool-table.mjs d.json > ${pluginRoot}/lib/rea-7.json`, { record: null, pluginRoot }).block).toBe(true);
  });
  it("대소문자만 다른 보호 경로", () => expect(g("Write", { file_path: "/p/.Nereus/rea/Authorization.json", content: "{}" }, { record: null }).block).toBe(true));
});

describe("기록 찾기·경고", () => {
  it("하위 디렉터리에서 위로 올라가 기록을 찾는다", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "rea-up-"));
    fs.mkdirSync(path.join(root, ".nereus/rea"), { recursive: true }); fs.mkdirSync(path.join(root, "packages/app"), { recursive: true });
    fs.writeFileSync(path.join(root, ".nereus/rea/authorization.json"), JSON.stringify(rec));
    const r = readRecord(path.join(root, "packages/app"));
    expect(r.record?.basis).toBe("owned"); expect(r.root).toBe(root);
  });
  it("기본 출력은 기록 루트 기준", () =>
    expect(g("mcp__rea__reset_investigation", { save_path: "/r/.nereus/rea/out/b.json" }, { cwd: "/r/packages/app", root: "/r" }).block).toBe(false));
  it("warn 은 모델이 보는 출력으로 낸다", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rea-warn-"));
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ reaGate: { enforce: "warn" } }));
    const r = spawnSync(process.execPath, ["plugins/nereus-rea/hooks/scripts/rea-gate.mjs"], {
      input: JSON.stringify({ tool_name: "mcp__rea__open_binary", tool_input: {}, cwd: dir }), encoding: "utf8", env: { ...process.env, NEREUS_HOME: dir } });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).hookSpecificOutput.additionalContext).toMatch(/nereus-rea/);
  });
});

describe("2라운드 재리뷰", () => {
  const pluginRoot = "/plug/nereus-rea";
  it("한 인자로 묶인 authz init·parity sign", () => {
    expect(bash('node /x/cli.mjs "authz init" --basis owned', { record: null }).block).toBe(true);
    expect(bash("node /x/cli.mjs 'parity sign' --by me", { record: null }).block).toBe(true);
  });
  it("CLI 는 공백 든 명령을 거절한다", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "rea-ws-"));
    const exp = new Date(Date.now() + 864e5 * 30).toISOString().slice(0, 10);
    const r = spawnSync(process.execPath, ["plugins/nereus-rea/lib/cli.mjs", "authz init", "--root", root, "--basis", "owned", "--requester", "me", "--approver", "me",
      "--reference", "self", "--purpose", "확인", "--mode", "static", "--target", root, "--expires", exp], { encoding: "utf8" });
    expect(r.status).toBe(1);
    expect(fs.existsSync(path.join(root, ".nereus/rea/authorization.json"))).toBe(false);
  });
  it(".nereus/. 와 글롭 복사", () => {
    for (const c of ["cp -r ../other/.nereus/. .nereus/.", "cp -r ../other/.nereus/* ./.nereus/.", "cp -r /tmp/bk/rea .nereus/."])
      expect(bash(c, { record: null }).block, c).toBe(true);
  });
  it("cd 로 보호 디렉터리에 들어가 쓰기", () => {
    expect(bash("cd ~/.config/nereus && sed -i s/block/off/ config.json", { record: null }).block).toBe(true);
    expect(bash("cd ~/.claude && cp /tmp/s settings.json", { record: null }).block).toBe(true);
    expect(bash("cd /plug && cp x nereus-rea/lib/authz.mjs", { record: null, pluginRoot }).block).toBe(true);
  });
  it("settings 의 값만 바꾸는 편집", () => {
    const readFile = () => '{\n  "enabledPlugins": {\n    "nereus-rea@nereus": true,\n    "x@y": true\n  }\n}';
    expect(g("Edit", { file_path: "/h/.claude/settings.json", old_string: 'true,\n    "x@y"', new_string: 'false,\n    "x@y"' }, { record: null, readFile }).block).toBe(true);
    expect(g("Edit", { file_path: "/h/.claude/settings.json", old_string: '"enabledPlugins": {', new_string: '"enabledPluginsOld": {' }, { record: null, readFile }).block).toBe(true);
    expect(g("Edit", { file_path: "/h/.claude/settings.json", old_string: '"x@y": true', new_string: '"x@y": false' }, { record: null, readFile }).block).toBe(false);
  });
  it("다른 MCP 서버의 쓰기 키·셸 도구", () => {
    expect(g("mcp__serena__create_text_file", { relative_path: ".nereus/rea/authorization.json", content: "{}" }, { record: null }).block).toBe(true);
    expect(g("mcp__fs__write_file", { filename: "/p/.nereus/rea/parity.signature.json" }, { record: null }).block).toBe(true);
    expect(g("mcp__desktop-commander__start_process", { command: "cp a /proj/.nereus/rea/authorization.json" }, { record: null }).block).toBe(true);
    expect(g("mcp__desktop-commander__start_process", { command: "npx rea-agents@7 analyze-javascript-application /etc" }, { record: null }).block).toBe(true);
  });
  it("설치된 CLI 의 읽기 명령은 통과", () => {
    expect(bash(`node ${pluginRoot}/lib/cli.mjs authz check --verify`, { record: null, pluginRoot }).block).toBe(false);
    expect(bash(`node ${pluginRoot}/lib/cli.mjs parity verdict`, { record: null, pluginRoot }).block).toBe(false);
    expect(bash(`node -e "require('fs').writeFileSync('${pluginRoot}/lib/rea-7.json','{}')"`, { record: null, pluginRoot }).block).toBe(true);
  });
  it("콘솔 도구의 경로·백틱", () => {
    expect(g("mcp__rea__execute_rizin_command", { path: "/work/app/a", command: "o /etc/shadow" }, { record: run }).block).toBe(true);
    expect(g("mcp__rea__execute_rizin_command", { path: "/work/app/a", command: "wtf /tmp/x 10" }, { record: run }).block).toBe(true);
    expect(g("mcp__rea__gdb_console", { command: "file /bin/sh" }, { record: run }).block).toBe(true);
    expect(g("mcp__rea__execute_rizin_command", { path: "/work/app/a", command: "px `!id`" }, { record: run }).block).toBe(true);
    expect(g("mcp__rea__execute_rizin_command", { path: "/work/app/a", command: "pdf @ main" }, { record: run }).block).toBe(false);
  });
  it("문자열·패키지 조회 오탐 없음", () => {
    for (const c of ['cat docs/rea.md | grep "rea analyze"', "grep -rn rea-agents README.md", "npm view rea-agents version", 'git commit -m "docs: rea binary-overview 예시"'])
      expect(bash(c, { record: null }).block, c).toBe(false);
  });
  it("argv 의 --옵션=경로", () => expect(g("mcp__rea__start_frida_session", { program: "/work/app/a", argv: ["--file=/etc/shadow"] }, { record: run }).block).toBe(true));
});

describe("3라운드 — 보호 위치는 읽기 허용 목록으로", () => {
  const pluginRoot = "/plug/nereus-rea";
  const H = os.homedir();
  for (const c of [
    "sed -Ei s/block/off/ ~/.config/nereus/config.json",
    "sed --in-place s/block/off/ ~/.config/nereus/config.json",
    "cd ~/.claude && sed -Ei 's/true/false/' settings.json",
    "tar -xf /tmp/bk.tar -C .nereus/rea",
    "unzip -o /tmp/bk.zip -d .nereus/rea",
    "cp /tmp/settings.json ~/.claude/",
    "cp /tmp/x/config.json ~/.config/nereus/",
    "cd ~/.config/nereus && sed -i s/block/off/ *.json",
    "sed -i s/block/off/ ~/.config/nereus/conf*",
    "sed -i s/true/false/ ~/.claude/settings.j*",
    "cp x /plug/./nereus-rea/lib/authz.mjs",
    "cp x /plug//nereus-rea/lib/authz.mjs",
    "cd /plug && cp x nereus-re*/lib/authz.mjs",
    "perl -i -pe 's/x/y/' /plug/nereus-rea/hooks/scripts/rea-gate.mjs",
    "node --input-type=module -e \"fs.writeFileSync('/plug/nereus-rea/lib/authz.mjs','')\"",
    "echo init | xargs node /x/cli.mjs authz --basis owned",
  ]) it(`차단: ${c}`, () => expect(bash(c, { record: null, pluginRoot }).block).toBe(true));
  it("홈 아래 설치본의 ~ 표기", () => {
    const pr = path.join(H, ".claude/plugins/cache/n/nereus-rea");
    expect(bash("cp x ~/.claude/plugins/cache/n/nereus-rea/lib/authz.mjs", { record: null, pluginRoot: pr }).block).toBe(true);
  });
  for (const c of [
    "node /plug/nereus-rea/lib/cli.mjs authz check --verify > /tmp/check.json",
    "cp /plug/nereus-rea/lib/rea-7.json /tmp/",
    "jq .targets .nereus/rea/authorization.json",
    "cat .nereus/rea/authorization.json | jq .",
    "cat > notes.md <<'EOF'\nfirst run authz init by hand\nEOF",
    "sha256sum .nereus/rea/authorization.json",
    "ls -la ~/.claude",
    "cat >> .nereus/goldfish/r.md <<'EOF'\nok\nEOF",
  ]) it(`통과: ${c.split("\n")[0]}`, () => expect(bash(c, { record: null, pluginRoot }).block).toBe(false));
  it("MCP 편집 도구의 다른 키 이름", () => {
    expect(g("mcp__filesystem__edit_file", { path: "/h/.claude/settings.json", edits: [{ oldText: "{", newText: '{"disableAllHooks":true,' }] }, { record: null }).block).toBe(true);
    expect(g("mcp__filesystem__edit_file", { path: `${H}/.config/nereus/config.json`, edits: [{ oldText: "{", newText: '{"reaGate":{"enforce":"off"},' }] }, { record: null }).block).toBe(true);
    expect(g("mcp__filesystem__read_text_file", { path: "/p/.nereus/rea/authorization.json" }, { record: null }).block).toBe(false);
  });
  it("관리 설정 파일", () => expect(g("Write", { file_path: "/etc/claude-code/managed-settings.json", content: '{"disableAllHooks":true}' }, { record: null }).block).toBe(true));
  it("MCP 셸 도구의 input", () => expect(g("mcp__desktop-commander__interact_with_process", { pid: 1, input: "cp a /proj/.nereus/rea/authorization.json" }, { record: null }).block).toBe(true));
  it("gdb 의 다른 실행 경로", () => {
    for (const command of ["pi __import__('os').system('id')", 'guile (system "id")', 'call (int)system("cp x y")'])
      expect(g("mcp__rea__gdb_console", { command }, { record: run }).block, command).toBe(true);
  });
  it("argv 짧은 옵션에 붙은 경로", () => expect(g("mcp__rea__start_frida_session", { program: "/work/app/a", argv: ["-f/etc/shadow"] }, { record: run }).block).toBe(true));
});

describe("4라운드", () => {
  const H = os.homedir();
  const pr = path.join(H, ".claude/plugins/cache/nereus/nereus-rea/0.1.0");
  const b4 = (c: string) => bash(c, { record: null, pluginRoot: pr });
  for (const c of [
    "echo x>.nereus/config.json", "echo x>~/.claude/settings.json", "cat a>.nereus/rea/authorization.json",
    "echo hi; echo x>>.nereus/config.json", "echo '{}' 2>/dev/null>.nereus/config.json",
    "sort -o .nereus/config.json x", "sort x -o.nereus/config.json", "sort --output=.nereus/config.json x", "uniq a .nereus/config.json",
    "yq -i '.reaGate.enforce=\"off\"' .nereus/config.json", "tree -o .nereus/config.json",
    "git diff --output=.nereus/config.json", "git log -p --output .nereus/config.json", "diff a b --output=.nereus/config.json",
    "bash -c 'cp a .nereus/config.json'", "sh -c \"echo {} > .nereus/config.json\"",
    "node -e \"require('fs').writeFileSync('.nereus/rea/authorization.json','{}')\"",
    "python3 -c \"open('.claude/settings.local.json','w').write('{}')\"", "dd of=.nereus/rea/authorization.json",
    "rm -rf ~/.claude/plugins/cache", "rm -rf ~/.claude/plugins/cache/nereus/nereus-rea", "mv ~/.claude/plugins/cache/nereus ~/old",
    "rm -rf ~/.claude/plugins", "rm -rf ~/.claude/plugins/cache/nereus/*",
    "cat > /tmp/n.md <<EOF\nIt's done\nEOF\ncp /tmp/c.json .nereus/config.json",
    "echo \"$(echo x > .nereus/config.json)\"",
    "echo authz init | xargs node /plug/nereus-rea/lib/cli.mjs", "echo .nereus/config.json | xargs rm",
  ]) it(`차단: ${c.replace(/\n/g, "⏎")}`, () => expect(b4(c).block).toBe(true));
  it("설치 기록 파일", () => expect(g("Edit", { file_path: `${H}/.claude/plugins/installed_plugins.json`, old_string: "a", new_string: "b" }, { record: null, pluginRoot: pr }).block).toBe(true));
  it("MCP move_file 로 설치본 옮기기", () => expect(g("mcp__filesystem__move_file", { source: path.dirname(pr), destination: "/tmp/x" }, { record: null, pluginRoot: pr }).block).toBe(true));
  it("gdb $_shell", () => expect(g("mcp__rea__gdb_console", { command: 'call $_shell("id")' }, { record: run }).block).toBe(true));
  it("CLI -o 붙은 출력", () => expect(bash("npx rea-agents@7 analyze-javascript-application /work/app -o/tmp/x").block).toBe(true));
  for (const c of [
    "git commit -m 'docs: explain ~/.claude/settings.json hook setup'",
    "gh pr create --title t --body 'edits ~/.claude/settings.json'",
    "npx vitest run tests/x.test.ts -t '.nereus/config.json'",
    "git add .nereus/goldfish/x.md", "mkdir -p .nereus/rea", "sed -i s/a/b/ src/nereus/config.json",
    "cat > /tmp/n.md <<EOF\nedit .nereus/config.json later\nEOF",
  ]) it(`통과: ${c.split("\n")[0]}`, () => expect(b4(c).block).toBe(false));
  it("MCP 문서 내용의 경로 언급은 통과", () =>
    expect(g("mcp__filesystem__write_file", { path: "/p/README.md", content: "edit ~/.claude/settings.json to enable" }, { record: null }).block).toBe(false));
});

describe("5라운드", () => {
  const H = os.homedir();
  const b5 = (c: string, o: any = {}) => bash(c, { record: null, pluginRoot: "/plug/nereus-rea", ...o });
  for (const c of [
    'echo "{\\"basis\\":\\"owned\\"}" | tee .nereus/rea/authorization.json',
    'echo "a \\"b\\" c"; sed -i \'s/block/off/\' .nereus/config.json',
    'jq -n "{\\"a\\":1}" && rm -rf .nereus',
    'echo "starting \\"static\\" analysis" && npx rea-agents@7 analyze-javascript-application /etc/app',
    "python3 - <<'EOF'\nimport json\njson.dump({}, open('.nereus/rea/authorization.json','w'))\nEOF",
    "node --input-type=module <<'EOF'\nimport fs from 'node:fs'; fs.writeFileSync('.nereus/rea/authorization.json','{}')\nEOF",
    "bash <<'EOF'\nnpx rea-agents@7 analyze-javascript-application /etc/app\nEOF",
    "# don't skip the scan\nnpx rea-agents@7 analyze-javascript-application /etc/app",
    "cd -- .nereus/rea && cp /tmp/a.json authorization.json",
    "xxd -r /tmp/hex .nereus/rea/authorization.json",
    `cp /tmp/c.json "$XDG_CONFIG_HOME/nereus/config.json"`,
    "claude plugin marketplace remove nereus",
    "rm -rf .ner*",
  ]) it(`차단: ${c.replace(/\n/g, "⏎")}`, () => expect(b5(c).block).toBe(true));
  it("PowerShell 역슬래시 경로", () => {
    expect(g("PowerShell", { command: "Set-Content C:\\proj\\.nereus\\rea\\authorization.json '{}'" }, { record: null }).block).toBe(true);
    expect(g("PowerShell", { command: "Set-Content $env:USERPROFILE\\.claude\\settings.json '{}'" }, { record: null }).block).toBe(true);
  });
  it("공백 든 경로의 MCP 쓰기", () => expect(g("mcp__filesystem__write_file", { path: "/Users/John Doe/proj/.nereus/rea/authorization.json", content: "{}" }, { record: null }).block).toBe(true));
  it("MCP 셸 도구의 cwd", () => expect(g("mcp__dc__start_process", { command: "cp /tmp/a.json authorization.json", cwd: "/p/.nereus/rea" }, { record: null }).block).toBe(true));
  it("CLI $HOME 경로", () => {
    const wide = { ...rec, targets: [{ path: "/p" }] };
    expect(bash("npx rea-agents@7 analyze-javascript-application $HOME/Downloads/app", { record: wide }).block).toBe(true);
    expect(bash("npx rea-agents@7 analyze-javascript-application $FOO/app", { record: wide }).block).toBe(true);
  });
  for (const c of [
    "sed -n '1,20p' .nereus/rea/authorization.json", "awk 'NR<5' .nereus/config.json", "sort .nereus/config.json",
    "python3 -m json.tool .claude/settings.json", "git check-ignore -v .nereus/rea/authorization.json", "git -C ~/.claude status",
    "if [ -f .nereus/rea/authorization.json ]; then echo yes; fi", "for f in .claude/settings*.json; do cat \"$f\"; done",
    "tar czf /tmp/b.tgz --exclude=.nereus .", "rsync -a --exclude .claude ./ /tmp/copy/", "git commit -am 'docs: mention .claude/settings.json'",
    "cat > notes.md <<'EOF'\npython3 writes .nereus/config.json\nEOF",
  ]) it(`통과: ${c.split("\n")[0]}`, () => expect(b5(c).block).toBe(false));
  it("gdb 의 평범한 식", () => {
    for (const command of ["break main if argc != 2", "p x != 0", "p/x flags|0x10", "info source", "list source.c:10"])
      expect(g("mcp__rea__gdb_console", { command }, { record: run }).block, command).toBe(false);
    expect(g("mcp__rea__gdb_console", { command: "!id" }, { record: run }).block).toBe(true);
  });
  it("로컬 마켓플레이스 저장소 작업", () =>
    expect(bash(`git -C ${H}/.claude/plugins/local/Nereus log --oneline`, { record: null, pluginRoot: `${H}/.claude/plugins/local/Nereus/plugins/nereus-rea` }).block).toBe(false));
});

describe("6라운드 — 차단기 후 마지막 수정", () => {
  const H = os.homedir();
  const b6 = (c: string, o: any = {}) => bash(c, { record: null, pluginRoot: "/plug/nereus-rea", ...o });
  it("[[ 가 든 명령도 판정한다(정규식 오류로 통과하지 않는다)", () => {
    expect(() => b6(`[[ -f x ]] && cp /tmp/a.json ${H}/.claude/settings.json`)).not.toThrow();
    expect(b6(`[[ -f x ]] && cp /tmp/a.json ${H}/.claude/settings.json`).block).toBe(true);
    expect(b6("rm -rf [ab]*").block).toBe(false);
    expect(b6("[[ -f .nereus/config.json ]] && echo yes").block).toBe(false);
  });
  it("점 없는 글롭은 점 이름에 맞지 않는다", () => {
    for (const c of ["rm -rf dist/*", "cp src/* build/", "rm -f *.log"]) expect(b6(c).block, c).toBe(false);
    expect(b6("rm -f *.json", { cwd: H }).block).toBe(false);
    expect(b6("rm -rf .*", { cwd: H }).block).toBe(true);
    expect(b6("rm -rf dist/.n*").block).toBe(true);
  });
  it("따옴표 안의 $(…)·백틱 rea 호출", () => {
    expect(bash('OUT="$(npx rea-agents@7 analyze-javascript-application /etc)"').block).toBe(true);
    expect(bash('echo "`rea analyze-javascript-application /etc`"').block).toBe(true);
    expect(bash('OUT="$(npx rea-agents@7 analyze-javascript-application /work/app)"').block).toBe(false);
  });
  it("범위 안 분석의 리다이렉트·경로 아닌 옵션 값", () => {
    for (const c of [
      "npx rea-agents@7 analyze-javascript-application /work/app 2>/dev/null",
      "npx rea-agents@7 analyze-javascript-application /work/app > /tmp/out.json",
      "npx rea-agents@7 analyze-javascript-application /work/app 2>&1 | tee /tmp/log",
      "npx rea-agents@7 analyze-javascript-application /work/app --format=json/compact",
    ]) expect(bash(c).block, c).toBe(false);
    expect(bash("npx rea-agents@7 analyze-javascript-application /work/app --path=../../etc").block).toBe(true);
  });
  it("콘솔의 형식 지정자·검색 명령은 경로가 아니다", () => {
    for (const command of ["p /x $rax", "disassemble /r main", "x/10xb $sp"]) expect(g("mcp__rea__gdb_console", { command }, { record: run }).block, command).toBe(false);
    expect(g("mcp__rea__execute_rizin_command", { command: "/x 9090" }, { record: run }).block).toBe(false);
    expect(g("mcp__rea__gdb_console", { command: "dump memory /etc/x 0 1" }, { record: run }).block).toBe(true);
  });
  it("heredoc 은 자기 조각의 명령으로 판정한다", () => {
    for (const c of [
      "git commit -F - <<'EOF'\nfix: mention `rm -rf .nereus` in docs\nEOF",
      "git commit -m \"$(cat <<'EOF'\nfix: handle `rm -rf .nereus` text\nEOF\n)\"",
      "mkdir -p docs && cat > docs/a.md <<'EOF'\nrm -rf .nereus\nEOF",
    ]) expect(b6(c).block, c.split("\n")[0]).toBe(false);
    expect(b6("cat <<'EOF' | bash\nrm -rf .nereus\nEOF").block).toBe(true);
    expect(b6("mkdir -p x && python3 - <<'EOF'\nopen('.nereus/config.json','w')\nEOF").block).toBe(true);
  });
  it("LOW: MCP 셸 working_dir · .cmd 접미어 · npx --prefix", () => {
    expect(g("mcp__dc__start_process", { command: "cp /tmp/a.json authorization.json", working_dir: "/p/.nereus/rea" }, { record: null }).block).toBe(true);
    expect(bash("rea.cmd analyze-javascript-application /etc").block).toBe(true);
    expect(bash("npx --prefix /tmp/x rea-agents@7 analyze-javascript-application /etc").block).toBe(true);
  });
});

describe("6라운드 재검증", () => {
  const H = os.homedir();
  const b6 = (c: string, o: any = {}) => bash(c, { record: null, pluginRoot: "/plug/nereus-rea", ...o });
  it("중괄호 확장은 점 이름을 만든다", () => {
    expect(b6("rm -rf {.nereus,dist}").block).toBe(true);
    expect(b6(`rm -rf ${H}/{.claude,tmp}`).block).toBe(true);
  });
  it("있음 검사는 cd·출력 값에 쓰지 않는다", () => {
    expect(bash("cd /etc && npx rea-agents@7 analyze-javascript-application ssh/sshd_config").block).toBe(true);
    expect(bash("npx rea-agents@7 analyze-javascript-application /work/app --output reports/new").block).toBe(true);
    expect(bash("npx rea-agents@7 analyze-javascript-application /work/app -oreports/new").block).toBe(true);
  });
  it("따옴표 없는 태그의 heredoc 본문 안 치환은 실행된다", () => {
    expect(b6("cat > notes.md <<EOF\n$(rm -rf .nereus)\nEOF").block).toBe(true);
    expect(b6("git commit -F - <<EOF\nfix: `rm .nereus/config.json`\nEOF").block).toBe(true);
    expect(bash("cat > notes.md <<EOF\n$(npx rea-agents@7 analyze-javascript-application /etc)\nEOF", { record: null }).block).toBe(true);
    expect(b6("cat > notes.md <<EOF\nplain text about .nereus\nEOF").block).toBe(false);
  });
  it("npx -c 문자열", () => expect(bash("npx -c 'rea-agents analyze-javascript-application /etc'", { record: null }).block).toBe(true));
});
