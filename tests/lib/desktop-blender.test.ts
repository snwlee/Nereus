import { describe, it, expect } from "vitest";
import fs from "node:fs";
import {
  clampExec,
  parsePort,
  buildSshArgs,
  parseHoldLine,
  parseInstance,
  buildMcpCommand,
  redact,
  configSnippets,
  DEFAULTS,
} from "../../plugins/nereus-game/lib/desktop-blender/desktop-blender.mjs";

const PS1 = "plugins/nereus-game/lib/desktop-blender/desktop/blender-hold.ps1";

describe("exec 정책", () => {
  it("full 은 받지 않고 모르는 값은 guarded", () => {
    expect(clampExec("full")).toBe("guarded");
    expect(clampExec(undefined)).toBe("guarded");
    expect(clampExec("off")).toBe("off");
    expect(DEFAULTS.exec).toBe("guarded");
  });
});

describe("터널", () => {
  it("맥 loopback 에서 데스크탑 loopback 으로만 잇는다", () => {
    const args = buildSshArgs({ host: "desktop-agent", port: 19876, holdScript: "D:\\x.ps1" });
    const L = args[args.indexOf("-L") + 1];
    expect(L).toBe("127.0.0.1:19876:127.0.0.1:19876");
    expect(args).toContain("ExitOnForwardFailure=yes");
  });

  it("범위 밖 포트는 기본값으로 되돌린다", () => {
    expect(parsePort("80")).toBe(DEFAULTS.port);
    expect(parsePort("abc")).toBe(DEFAULTS.port);
    expect(parsePort("20000")).toBe(20000);
  });
});

describe("hold 스크립트 출력", () => {
  it("READY 줄에서 pid 와 인스턴스 경로를 얻는다", () => {
    const r = parseHoldLine("READY 4242 C:\\Users\\claude-agent\\AppData\\Local\\rust-blender-mcp\\instances\\4242.json\r\n");
    expect(r.kind).toBe("ready");
    expect(r.pid).toBe(4242);
    expect(r.instancePath).toMatch(/4242\.json$/);
  });

  it("오류 코드를 구분하고 나머지 줄은 무시한다", () => {
    expect(parseHoldLine("NO_BLENDER").kind).toBe("fail");
    expect(parseHoldLine("PORT_BUSY 19876").code).toBe("PORT_BUSY");
    expect(parseHoldLine("Blender 4.2.0").kind).toBe("other");
  });
});

describe("인스턴스 파일", () => {
  const ok = JSON.stringify({ pid: 1, token: "abc123", tcp: "127.0.0.1:19876" });

  it("토큰과 loopback 주소를 읽는다 (BOM 허용)", () => {
    expect(parseInstance("\uFEFF" + ok, 19876).token).toBe("abc123");
  });

  it("토큰이 없거나 loopback 이 아니거나 포트가 다르면 거부한다", () => {
    expect(() => parseInstance(JSON.stringify({ pid: 1, tcp: "127.0.0.1:19876" }), 19876)).toThrow();
    expect(() => parseInstance(JSON.stringify({ pid: 1, token: "t", tcp: "0.0.0.0:19876" }), 19876)).toThrow();
    expect(() => parseInstance(ok, 20000)).toThrow();
    expect(() => parseInstance("not json", 19876)).toThrow();
  });
});

describe("MCP 실행 명령", () => {
  it("토큰은 환경변수로만 가고 argv 에는 없다", () => {
    const c = buildMcpCommand({ bin: "rust-blender-mcp", port: 19876, token: "SECRET-TOKEN", exec: "full", env: { A: "1" } });
    expect(c.args.join(" ")).not.toContain("SECRET-TOKEN");
    expect(c.env.BMCP_TOKEN).toBe("SECRET-TOKEN");
    expect(c.env.A).toBe("1");
    expect(c.args).toEqual(["--exec", "guarded", "--connect", "127.0.0.1:19876"]);
  });

  it("로그에서 토큰을 지운다", () => {
    expect(redact("bad token SECRET-TOKEN here", "SECRET-TOKEN")).toBe("bad token <redacted> here");
  });
});

describe("등록 조각", () => {
  it("Claude Code 와 Codex 설정이 같은 명령을 가리킨다", () => {
    const c = configSnippets();
    expect(c.claude).toBe("claude mcp add --scope user blender -- desktop-blender mcp");
    expect(c.codex).toContain('[mcp_servers.blender]');
    expect(c.codex).toContain('args = ["mcp"]');
  });
});

describe("blender-hold.ps1 불변식", () => {
  const body = fs.readFileSync(PS1, "utf8");

  it("ASCII 만 쓴다 (PowerShell 5.1 은 BOM 없는 UTF-8 을 CP949 로 읽는다)", () => {
    expect(/[^\x20-\x7e\t\r\n]/.test(body)).toBe(false);
  });

  it("loopback 에만 listen 하고 토큰을 출력하지 않는다", () => {
    expect(body).toContain('"127.0.0.1:$Port"');
    expect(body).not.toMatch(/0\.0\.0\.0/);
    expect(body).not.toMatch(/Write-Host[^\n]*token/i);
  });

  it("Blender 4.2 미만을 거부한다", () => {
    expect(body).toMatch(/-lt 402/);
  });
});

describe("setup-desktop.ps1 / 예제 / 준비 스크립트", () => {
  const dir = "plugins/nereus-game/lib/desktop-blender";
  const setup = fs.readFileSync(`${dir}/desktop/setup-desktop.ps1`, "utf8");

  it("ASCII 전용이고 두 다운로드를 sha256 으로 검증한다", () => {
    expect(/[^\x20-\x7e\t\r\n]/.test(setup)).toBe(false);
    expect(setup).toContain("Get-FileHash");
    expect(setup).toMatch(/\$McpVer = "0\.5\.5"/);
    expect(setup).toContain("198bd78e625f1daf14a9ffb34d6f8d6f6365b4c025356a1f6196abb02b4eb036");
    expect(setup).toContain("282b9bfc14065d6341c0d70d83992f80bde09d99e0099bff260c94bbec93803d");
  });

  it("브리지 dll 이 없으면 검증 안 된 자동 다운로드로 가지 않고 멈춘다", () => {
    expect(setup).toMatch(/bmcp_bridge\.dll.*throw/);
  });

  it("doctor 를 guarded 로 돌린다", () => {
    expect(setup).toContain("--exec guarded");
  });

  it("예제가 예산·UV·스케일·glb·렌더를 검증하고 준비 스크립트는 꺼짐에 75 로 끝난다", () => {
    const ex = fs.readFileSync(`${dir}/desktop/example_crate.py`, "utf8");
    for (const k of ["BUDGET_TRIS", "smart_project", "export_scene.gltf", "render.render", "SIZE_M"]) expect(ex).toContain(k);
    const sh = fs.readFileSync(`${dir}/desktop-blender-setup.sh`, "utf8");
    expect(sh).toContain("exit 75");
    expect(sh).toContain("GPU busy");
  });
});
