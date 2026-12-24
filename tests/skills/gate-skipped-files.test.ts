// 완료 게이트가 통째로 건너뛰던 파일의 회귀 테스트. 실제 git 저장소에서 gate.mjs 를 돌린다.
import { describe, it, expect, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const GATE = fileURLToPath(new URL("../../plugins/nereus/skills/finish/scripts/gate.mjs", import.meta.url));
// 게이트가 이 파일 자체를 잡지 않게 마커를 나눠서 만든다.
const MARK = "TO" + "DO";
const dirs: string[] = [];

function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nereus-gate-"));
  dirs.push(dir);
  const git = (...args: string[]) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", ...args], { cwd: dir });
  const write = (file: string, body: string | Buffer) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), body);
  };
  git("init", "-q", "-b", "main");
  write("seed.txt", "seed\n");
  git("add", "-A");
  git("commit", "-qm", "seed");
  const gateIn = (sub: string, ...args: string[]) =>
    spawnSync(process.execPath, [GATE, ...args], { cwd: path.join(dir, sub), encoding: "utf8", env: { ...process.env, HOME: dir, USERPROFILE: dir, CLAUDE_CONFIG_DIR: path.join(dir, ".git", "cfg") } }).stdout;
  const gate = (...args: string[]) => gateIn(".", ...args);
  return { dir, git, write, gate, gateIn };
}

// Windows 의 git 은 래퍼가 자식을 띄운다. 버퍼 초과로 git 이 종료되면 자식이 잠깐 남아 폴더를 붙잡는다(EBUSY).
// rmSync 는 이 재시도를 지키지 않아 비동기 rm 을 쓴다.
afterEach(async () => {
  for (const d of dirs.splice(0)) await fs.promises.rm(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
}, 60_000);

describe("게이트 — 비ASCII 이름", () => {
  it("한글 이름의 미추적 파일을 검사한다", () => {
    const r = repo();
    r.write("소스/새 파일.js", `// ${MARK}\n`);
    expect(r.gate()).toContain("[todo_marker] 소스/새 파일.js");
  });
  it("한글 이름의 staged 파일을 앞 문서 파일에 섞지 않는다", () => {
    const r = repo();
    r.write("a.md", "doc\n");
    r.write("한글.js", `// ${MARK}\n`);
    r.git("add", "-A");
    expect(r.gate()).toContain("[todo_marker] 한글.js");
  });
});

describe("게이트 — git 이 바이너리로 보는 소스", () => {
  const source = `const a = "\0";\n// ${MARK}\n`;
  it("git add 한 NUL 소스를 검사한다", () => {
    const r = repo();
    r.write("src/[a].js", source);
    r.git("add", "-A");
    expect(r.gate()).toContain("[todo_marker] src/[a].js");
  });
  it("--base 범위의 커밋된 NUL 소스를 검사한다", () => {
    const r = repo();
    r.git("switch", "-qc", "topic");
    r.write("src/a.js", source);
    r.git("add", "-A");
    r.git("commit", "-qm", "add");
    expect(r.gate("--base", "main")).toContain("[todo_marker] src/a.js");
  });
  it("staged 이미지는 본문을 읽지 않는다", () => {
    const r = repo();
    r.write("a.png", Buffer.from(`\x89PNG\0\n// ${MARK}\n`));
    r.git("add", "-A");
    expect(r.gate()).toContain("완료 무결성: **통과**");
  });
});

describe("게이트 — 큰 파일", () => {
  const filler = "const a = 1;\n".repeat(20000); // 260,000자
  it("200,000자를 넘는 미추적 파일을 검사한다", () => {
    const r = repo();
    r.write("big.js", `${filler}// ${MARK}\n`);
    expect(r.gate()).toContain("[todo_marker] big.js");
  });
  it("1MB 를 넘는 staged diff 도 끝까지 검사한다", () => {
    const r = repo();
    r.write("big.js", `${filler.repeat(6)}// ${MARK}\n`);
    r.git("add", "-A");
    expect(r.gate()).toContain("[todo_marker] big.js");
  });
  it("검사 상한을 넘는 텍스트는 조용히 넘기지 않고 차단한다", () => {
    const r = repo();
    r.write("huge.json", "a\n".repeat(6 * 1024 * 1024));
    const out = r.gate();
    expect(out).toContain("[unscanned] huge.json");
    r.write(".nereus/config.json", JSON.stringify({ gate: { exclude: [{ glob: "huge.json", category: "unscanned" }] } }));
    r.write(".gitignore", ".nereus/\n");
    expect(r.gate()).toContain("완료 무결성: **통과**");
  });
  it("상한을 넘는 바이너리는 차단하지 않는다", () => {
    const r = repo();
    r.write("a.mp4", Buffer.alloc(12 * 1024 * 1024));
    expect(r.gate()).toContain("완료 무결성: **통과**");
  });
});

// Windows 는 chmod 000 과 따옴표 파일명을 지원하지 않고, root 는 권한을 무시한다.
const posixUser = process.platform !== "win32" && process.getuid?.() !== 0;

describe("게이트 — 조용히 통과하던 경로", () => {
  it("없는 --base 는 차단한다", () => {
    expect(repo().gate("--base", "nope")).toContain("[unscanned] git diff nope...HEAD");
  });
  it("커밋이 없는 저장소는 차단하지 않는다", () => {
    const r = repo();
    r.git("switch", "-q", "--orphan", "fresh");
    expect(r.gate()).toContain("완료 무결성: **통과**");
  });
  it("하위 디렉터리에서 돌려도 NUL 소스와 다른 폴더의 미추적 파일을 검사한다", () => {
    const r = repo();
    r.write("sub/a.js", `"\0";\n// ${MARK}\n`);
    r.git("add", "-A");
    r.write("other/b.js", `// ${MARK}\n`);
    const out = r.gateIn("sub");
    expect(out).toContain("[todo_marker] sub/a.js");
    expect(out).toContain("[todo_marker] other/b.js");
  });
  it.runIf(posixUser)("읽을 수 없는 미추적 파일은 차단한다", () => {
    const r = repo();
    r.write("locked.js", "x\n");
    fs.chmodSync(path.join(r.dir, "locked.js"), 0o000);
    expect(r.gate()).toContain("[unscanned] locked.js");
  });
  it.runIf(posixUser)("git 이 헤더를 인용하는 이름은 차단한다", () => {
    const r = repo();
    r.write('q"x.js', `// ${MARK}\n`);
    r.git("add", "-A");
    expect(r.gate()).toContain('[unscanned] q"x.js');
  });
  it("NUL 소스의 이름만 바꾸면 원래 있던 마커를 새 지적으로 내지 않는다", () => {
    const r = repo();
    r.write("old.js", `"\0";\n// ${MARK}\n`);
    r.git("add", "-A");
    r.git("commit", "-qm", "old");
    r.git("mv", "old.js", "new.js");
    expect(r.gate()).toContain("완료 무결성: **통과**");
  });
  it("같은 파일의 unscanned 는 한 번만 낸다", () => {
    const r = repo();
    r.write('big.bin', "\0" + "a\n".repeat(12 * 1024 * 1024));
    r.git("add", "-A");
    expect(r.gate().match(/\[unscanned\] big\.bin/g)).toHaveLength(1);
  });
  it("검사 대상이 아닌 큰 문서는 차단하지 않는다", () => {
    const r = repo();
    r.write("huge.txt", "a\n".repeat(6 * 1024 * 1024));
    expect(r.gate()).toContain("완료 무결성: **통과**");
  });
});

describe("게이트 — 바이너리 확장자 범위", () => {
  const body = `\0\n// ${MARK}\n`;
  it("미추적 .db 는 지금처럼 검사한다", () => {
    const r = repo();
    r.write("a.db", body);
    expect(r.gate()).toContain("[todo_marker] a.db");
  });
  it("staged .db 는 지금처럼 본문을 읽지 않는다", () => {
    const r = repo();
    r.write("a.db", body);
    r.git("add", "-A");
    expect(r.gate()).toContain("완료 무결성: **통과**");
  });
});
