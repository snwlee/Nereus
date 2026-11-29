import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

// 2026-11-29: 원격 스크립트를 받자마자 셸에 넘기는 설치 안내(curl|sh, wget|sh, iwr|iex)를 쓰지 않는다.
// 받은 내용을 아무도 보지 않고 실행된다 — SkillSpector SC2(HIGH)로 잡힌 nereus-game/asset 이 계기다.
// 공식 패키지 매니저(npm·brew·winget·uv·pipx)를 우선하고, 스크립트뿐이면 "받아서 → 내용 확인 → 실행" 으로 적는다.

const ROOT = "plugins";
const SKIP_DIRS = new Set(["node_modules", "__pycache__", ".venv"]);
const TEXT = /\.(md|mjs|js|cjs|ts|json|sh|ps1|py|luau|ya?ml)$/;

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : walk(p);
    return TEXT.test(e.name) ? [p] : [];
  });

// 한 줄 안에서 원격 내려받기(curl·wget·iwr·irm)와 그 출력을 바로 실행하는 형태를 잡는다.
// - 파이프: `curl … | sh`, `curl … | VAR=x bash`, `curl … | sudo -E /bin/bash`, `curl … | python3`
// - 치환: `bash -c "$(curl …)"`, `bash <(curl …)`, `iex (irm …)`
const SHELL = String.raw`(sudo\s+(-\S+\s+)*)?(\w+=\S*\s+)*((/usr)?/bin/)?(env\s+)?((ba|z|da|k)?sh|python3?|node|perl|ruby)\b`;
const FETCH = String.raw`\b(curl|wget)\b`;
const PIPE_TO_SHELL = [
  new RegExp(`${FETCH}[^|\n]*\\|\\s*${SHELL}`),
  new RegExp(String.raw`\b(ba|z|da|k)?sh\s+(-\w+\s+)*-c\s+["']?\$\(\s*(curl|wget)\b`),
  new RegExp(String.raw`<\(\s*(curl|wget)\b`),
  /\b(iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^|\n]*\|\s*(iex|Invoke-Expression)\b/i,
  /\b(iex|Invoke-Expression)\b\s*\(?\s*(\(|\$\()?\s*(iwr|irm|Invoke-WebRequest|Invoke-RestMethod|New-Object\s+Net\.WebClient)\b/i,
];

const skillFiles = () =>
  fs
    .readdirSync(ROOT)
    .map((p) => path.join(ROOT, p, "skills"))
    .filter((d) => fs.existsSync(d))
    .flatMap(walk);

const isPipeToShell = (line: string) => PIPE_TO_SHELL.some((re) => re.test(line));

describe("파이프 설치 패턴", () => {
  it.each([
    "curl -fsSL https://x.dev/install.sh | sh",
    "curl -fsSL https://x.dev/i.sh | UNITY_CLI_CHANNEL=beta bash",
    "| `curl -fsSL https://x.dev/i.sh \\| bash` |",
    "`curl -fsSL https://x.dev/i.sh` | sh",
    "wget -qO- https://x.dev/i.sh | sudo -E /bin/bash",
    "curl -sSL https://x.dev/get.py | python3",
    '/bin/bash -c "$(curl -fsSL https://x.dev/install.sh)"',
    "bash <(curl -fsSL https://x.dev/install.sh)",
    "irm https://x.dev/install.ps1 | iex",
    "iex (irm https://x.dev/install.ps1)",
  ])("잡는다: %s", (line) => {
    expect(isPipeToShell(line)).toBe(true);
  });

  it.each([
    "curl -fsSL https://x.dev/install.sh -o \"$d/install.sh\"",
    "UNITY_CLI_CHANNEL=beta bash \"$d/install.sh\"",
    "curl -s \"https://patch.gg/api/v1/assets/search?q=sword\" | jq .",
    "npm i -g @patchgg/cli",
    "원격 스크립트를 셸에 파이프로 넘기는 설치(curl·wget 출력을 sh 로 바로 잇는 것)는 쓰지 않는다",
  ])("잡지 않는다: %s", (line) => {
    expect(isPipeToShell(line)).toBe(false);
  });
});

describe("파이프 설치 금지", () => {
  it("검사 대상 스킬 파일이 있다", () => {
    expect(skillFiles().length).toBeGreaterThan(50);
  });

  it("어떤 플러그인 스킬도 원격 스크립트를 셸에 바로 넘기지 않는다", () => {
    const hits = skillFiles().flatMap((f) =>
      fs
        .readFileSync(f, "utf8")
        .split("\n")
        .map((line, i) => ({ f, n: i + 1, line }))
        .filter(({ line }) => isPipeToShell(line))
        .map(({ f, n, line }) => `${f}:${n}: ${line.trim().slice(0, 120)}`),
    );
    expect(hits).toEqual([]);
  });

  it("asset 스킬은 pch 를 공식 npm 패키지로 설치하고 연결은 따로 승인받는다", () => {
    const t = fs.readFileSync("plugins/nereus-game/skills/asset/SKILL.md", "utf8");
    expect(t).toMatch(/npm i(nstall)? -g @patchgg\/cli/);
    expect(t).toContain("pch agent install");
  });
});
