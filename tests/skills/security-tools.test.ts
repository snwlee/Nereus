import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { TOOLS } from "../../plugins/nereus/skills/setup/scripts/detect.mjs";

// 2026-12-10: 외부 보안 도구 3개를 옵트인 안내로만 붙였다(소스 vendoring 없음).
// - 0security: 사용자가 원할 때 저장소 전체 스캔. 결과는 security 판정 규칙으로 다시 거른다.
//   공식 설치는 curl|bash 라 릴리스 바이너리 + attestation·sha256 대조로 안내한다. npm 의 같은 이름은 공식 게시본이 아니다.
// - Claude-BugHunter: 웹앱 블랙박스 점검 스킬 번들. 설치 전 skill-audit, 본인 소유·허가 대상에만.
// - Decepticon: 자율 레드팀 에이전트. setup 안내에만(링크·설명·설치·범위), security·review 에는 연결하지 않는다.

const read = (f: string) => fs.readFileSync(f, "utf8");
const security = read("plugins/nereus/agents/security.md");
const setup = read("plugins/nereus/skills/setup/SKILL.md");
const review = read("plugins/nereus/skills/review/SKILL.md");

// setup 에서 한 도구의 항목(그 줄부터 다음 최상위 "- " 항목 전까지)만 잘라 본다.
const entry = (doc: string, name: string) => {
  const lines = doc.split("\n");
  const at = lines.findIndex((l) => l.startsWith(`- ${name}`));
  expect(at, `${name} 항목이 없다`).toBeGreaterThanOrEqual(0);
  const end = lines.findIndex((l, i) => i > at && (/^- /.test(l) || /^#/.test(l)));
  return lines.slice(at, end < 0 ? undefined : end).join("\n");
};

describe("0security — 저장소 전체 스캔 옵트인", () => {
  it("security 에이전트: 사용자가 원할 때만, 변경분 리뷰는 그대로, 결과는 판정 규칙으로 재판정", () => {
    expect(security).toMatch(/0security/);
    const line = security.split("\n").find((l) => l.includes("0security"))!;
    expect(line).toMatch(/사용자가 원하면/);
    expect(line).toMatch(/저장소 전체/);
    expect(security).toMatch(/0security[^\n]*(판정 규칙)/);
    expect(security).toMatch(/0security[^\n]*needs_validation/);
    expect(security).toMatch(/0security[^\n]*미검증/);
  });

  it("setup: 릴리스 바이너리를 attestation·체크섬으로 확인하고 파이프 설치·npm 을 쓰지 않는다", () => {
    const e = entry(setup, "0security");
    expect(e).toContain("https://github.com/0sec-labs/0security");
    expect(e).toContain("gh release download -R 0sec-labs/0security");
    expect(e).toContain("gh attestation verify checksums.txt --repo 0sec-labs/0security");
    expect(e).toMatch(/sha256sum --check --ignore-missing checksums\.txt/);
    expect(e).toMatch(/Get-FileHash/);
    expect(e).toMatch(/npm[^\n]*공식 게시본이 아니/);
    expect(e).not.toMatch(/install\.sh/);
    expect(e).toContain("0security scan");
    expect(e).toMatch(/creds_run/);
    expect(e).toMatch(/not verified|미검증/);
    expect(e).toMatch(/본인 소유|허가/);
  });

  it("detect: 선택 도구로 감지하고 설치 명령은 gh release download 다", () => {
    const t = TOOLS.find((x: any) => x.bin === "0security");
    expect(t).toBeTruthy();
    expect(t.required).toBe(false);
    for (const k of ["darwin", "win32", "linux"]) {
      expect(t.install[k]).toContain("gh release download -R 0sec-labs/0security");
      expect(t.install[k]).not.toMatch(/install\.sh|npm/);
    }
  });
});

describe("Claude-BugHunter — 웹앱 블랙박스 점검 옵트인", () => {
  it("setup: skill-audit 를 먼저 하고, 범위를 적고, 공식 마켓플레이스로 설치한다", () => {
    const e = entry(setup, "Claude-BugHunter");
    expect(e).toContain("https://github.com/elementalsouls/Claude-BugHunter");
    const audit = e.indexOf("nereus:skill-audit");
    const add = e.indexOf("/plugin marketplace add elementalsouls/Claude-BugHunter");
    expect(audit).toBeGreaterThanOrEqual(0);
    expect(add).toBeGreaterThan(audit);
    expect(e).toContain("/plugin install claude-bughunter@elementalsouls");
    expect(e).toMatch(/본인 소유/);
    expect(e).toMatch(/허가/);
    expect(e).toMatch(/블랙박스/);
    expect(e).toMatch(/옵트인|원할 때만/);
  });

  it("security 에이전트에는 한 줄만 있다", () => {
    expect(security.split("\n").filter((l) => /BugHunter/.test(l))).toHaveLength(1);
  });
});

describe("Decepticon — setup 안내에만", () => {
  it("setup: 링크·설명·받아서 읽고 실행하는 설치·범위 문구", () => {
    const e = entry(setup, "Decepticon");
    expect(e).toContain("https://github.com/BitterSecurity/Decepticon");
    expect(e).toMatch(/레드팀/);
    expect(e).toContain("curl -fsSL https://decepticon.red/install -o");
    expect(e).toMatch(/승인받아/);
    expect(e).toContain("Invoke-WebRequest https://decepticon.red/install.ps1 -OutFile");
    expect(e).toMatch(/전문을 읽/);
    expect(e).toMatch(/서면 허가/);
    expect(e).toMatch(/격리된 환경/);
  });

  it("security 에이전트·review 흐름에는 연결하지 않는다", () => {
    expect(security).not.toMatch(/Decepticon/i);
    expect(review).not.toMatch(/Decepticon/i);
  });
});
