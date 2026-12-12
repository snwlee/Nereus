import { describe, expect, it } from "vitest";
import { readFileSync, writeFileSync, mkdtempSync, chmodSync, mkdirSync, copyFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const d = "plugins/nereus/skills/design";
const read = (f: string) => readFileSync(f, "utf8");
const CLI = join(process.cwd(), d, "scripts/stitch-headers.mjs");
const run = (args: string[], env: Record<string, string>) =>
  spawnSync("node", [CLI, ...args], { encoding: "utf8", env: { PATH: process.env.PATH ?? "", ...env } });

describe("레퍼런스 소스 목록", () => {
  const doc = read(`${d}/references/reference-sources.md`);
  it("다섯 소스와 원칙을 담는다", () => {
    for (const t of ["Refero", "Collect UI", "Muzli", "Page Flows", "Mobbin", "로그인·유료 벽은 넘지 않는다", "아이디어용", "Orca 내장 브라우저", "reference-style.md"]) expect(doc).toContain(t);
    expect(doc).toContain("Mobbin MCP와 유료 구독도 쓰지 않는다");
  });
  it("SKILL.md 가 direction 앞에서 두 문서를 연결한다", () => {
    const s = read(`${d}/SKILL.md`);
    const at = s.indexOf("references/reference-sources.md");
    expect(at).toBeGreaterThan(s.indexOf("references/reference-style.md"));
    expect(at).toBeLessThan(s.indexOf("### 1. direction"));
    expect(s).toContain("references/stitch-mcp.md");
    expect(s).toContain("오너가 Stitch 에서 키를 만들어 CredStore 에 넣어야 함");
  });
});

describe("Stitch MCP 문서", () => {
  const doc = read(`${d}/references/stitch-mcp.md`);
  it("엔드포인트·헤더·CredStore·비용 게이트·Claude/Codex 설정", () => {
    for (const t of ["https://stitch.googleapis.com/mcp", "X-Goog-Api-Key", "design.stitch-api-key", "비용 승인 게이트", "headersHelper", "http_headers_helper", "건너뛴다", "**후보**다"]) expect(doc).toContain(t);
  });
  it("키 값 형태를 문서에 적지 않는다", () => expect(doc).not.toMatch(/AIza[0-9A-Za-z_-]{20,}/));
});

describe("stitch-headers.mjs", () => {
  it("키가 없으면 건너뛰기 안내와 종료코드 3", () => {
    const r = run(["status"], {});
    expect(r.status).toBe(3);
    expect(r.stdout).toContain("key-missing");
    expect(r.stderr).toContain("CredStore");
  });
  it("키 파일이 있으면 status 는 값을 내지 않고, headers 는 헤더 JSON", () => {
    const dir = mkdtempSync(join(tmpdir(), "stitch-"));
    const f = join(dir, "key");
    writeFileSync(f, "TESTKEY123\n");
    chmodSync(f, 0o600);
    const s = run(["status"], { STITCH_API_KEY_FILE: f });
    expect(s.status).toBe(0);
    expect(s.stdout).toBe("stitch: key-present\n");
    expect(s.stdout + s.stderr).not.toContain("TESTKEY123");
    const h = run(["headers"], { STITCH_API_KEY_FILE: f });
    expect(JSON.parse(h.stdout)).toEqual({ "X-Goog-Api-Key": "TESTKEY123" });
  });
  it.skipIf(process.platform === "win32")("권한이 열린 파일·빈 파일은 거절한다", () => {
    const dir = mkdtempSync(join(tmpdir(), "stitch-"));
    const open = join(dir, "open");
    writeFileSync(open, "K");
    chmodSync(open, 0o644);
    expect(run(["headers"], { STITCH_API_KEY_FILE: open }).status).toBe(3);
    const empty = join(dir, "empty");
    writeFileSync(empty, "\n");
    chmodSync(empty, 0o600);
    expect(run(["headers"], { STITCH_API_KEY_FILE: empty }).status).toBe(3);
  });
  it("공백이 든 경로나 심볼릭 링크로 불러도 실행된다", () => {
    const dir = mkdtempSync(join(tmpdir(), "stitch sp-"));
    mkdirSync(join(dir, "a b"));
    const copy = join(dir, "a b", "stitch-headers.mjs");
    copyFileSync(CLI, copy);
    const link = join(dir, "link.mjs");
    symlinkSync(copy, link);
    for (const p of [copy, link]) {
      const r = spawnSync("node", [p, "status"], { encoding: "utf8", env: { PATH: process.env.PATH ?? "" } });
      expect(r.status).toBe(3);
      expect(r.stdout).toContain("key-missing");
    }
  });
  it("키 경로가 디렉터리면 거절한다", () => expect(run(["headers"], { STITCH_API_KEY_FILE: tmpdir() }).status).toBe(3));
  it("알 수 없는 모드는 2", () => expect(run(["x"], {}).status).toBe(2));
});
