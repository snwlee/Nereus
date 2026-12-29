import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { posix } from "../helpers/posix-path";
import { loadExtensions } from "../../plugins/nereus/hooks/scripts/lib/extensions.mjs";
import { routePrompt } from "../../plugins/nereus/hooks/scripts/lib/router.mjs";
import { detectStack, detectTestRunner } from "../../plugins/nereus/hooks/scripts/lib/stack.mjs";

// 실제 계약: readInventory 가 돌려주는 형태({name, enabled, installPath})를 그대로 넣는다.
const records = [{ name: "nereus-game@nereus", enabled: true, installPath: "plugins/nereus-game" }];
const readJson = (p: string) => JSON.parse(fs.readFileSync(p, "utf8"));

describe("nereus-game 배선", () => {
  it("확장이 라우터와 스택에 실제로 붙는다", () => {
    const ext = loadExtensions({ readJson, records });
    expect(ext.routes.length).toBeGreaterThan(0);
    const hits = routePrompt("로블록스 유즈맵 만들자", { extraRoutes: ext.routes });
    expect(hits.some((h) => h.skill.startsWith("nereus-game:"))).toBe(true);
    const fsx = { exists: (p: string) => p.endsWith("default.project.json"), readFile: () => "" };
    expect(detectStack("/proj", fsx, { extraStacks: ext.stacks })).toContain("roblox");
  });

  it("코어 워크플로 스킬 이름을 재사용하지 않는다", () => {
    const ext = loadExtensions({ readJson, records });
    const banned = ["intake", "spec", "build", "review", "finish"];
    for (const r of ext.routes) {
      expect(banned).not.toContain(r.skill.split(":")[1]);
    }
  });
});

// 회귀: 확장이 선언한 라우트가 실재하지 않는 스킬을 가리켜, 설치하면 라우터가
// 모델에게 없는 스킬을 부르라고 지시했다. 게이트의 unwired 검사는 실행 스크립트만 본다.
describe("라우트가 가리키는 스킬이 실재한다", () => {
  it("선언된 모든 route.skill 에 대응하는 SKILL.md 가 있다", () => {
    const ext = loadExtensions({ readJson, records });
    expect(ext.routes.length).toBeGreaterThan(0);
    for (const r of ext.routes) {
      const [plugin, skill] = r.skill.split(":");
      expect(plugin, r.skill).toBe("nereus-game");
      expect(fs.existsSync(`plugins/nereus-game/skills/${skill}/SKILL.md`), r.skill).toBe(true);
    }
  });
});

describe("도메인 라우트와 Unity 스택", () => {
  it("도메인 라우트 6종과 Unity 스택이 확장에 선언돼 있다", () => {
    const ext = loadExtensions({ readJson, records });
    const skills = ext.routes.map((r) => r.skill);
    for (const s of ["level", "narrative", "gameux", "asset", "balance", "unity"]) {
      expect(skills, s).toContain(`nereus-game:${s}`);
    }
    expect(ext.stacks.map((s: any) => s.name)).toContain("unity");
  });

  it("Unity 프로젝트에서 코어가 확장 스택을 인식한다", () => {
    const ext = loadExtensions({ readJson, records });
    const fsx = {
      exists: (p: string) => posix(p).endsWith("ProjectSettings/ProjectVersion.txt") || posix(p).endsWith("Packages/manifest.json"),
      readFile: () => "",
    };
    expect(detectStack("/proj", fsx, { extraStacks: ext.stacks })).toContain("unity");
    expect(detectTestRunner("/proj", fsx, { extraStacks: ext.stacks })?.runner).toBe("unity-test-framework");
  });
});

describe("switch 라우트", () => {
  it("선언돼 있고 스킬이 실재하며 라우팅된다", () => {
    const ext = loadExtensions({ readJson, records });
    expect(ext.routes.map((r) => r.skill)).toContain("nereus-game:switch");
    const hits = routePrompt("스위치 이식 준비하자", { extraRoutes: ext.routes });
    expect(hits.some((h) => h.skill === "nereus-game:switch")).toBe(true);
  });
});

describe("pixelcore 안내 (외부 스킬, 엔진 미포함)", () => {
  it("asset 스킬이 pixelcore 를 안내하고 Flutter·Unity 에는 쓰지 말라고 한다", () => {
    const body = fs.readFileSync("plugins/nereus-game/skills/asset/SKILL.md", "utf8");
    expect(body).toContain("pixelcore");
    expect(body).toMatch(/Flutter·Unity·로블록스 게임에는 엔진을 쓰지 않는다/);
  });

  it("픽셀아트 요청이 asset 라우트로 간다", () => {
    const ext = loadExtensions({ readJson, records });
    const route = ext.routes.find((r) => r.skill === "nereus-game:asset");
    expect(new RegExp((route as any).re, "i").test("브라우저용 픽셀아트 루프 만들어줘")).toBe(true);
  });
});

describe("Blender MCP (rust-blender-mcp) 안내", () => {
  const body = fs.readFileSync("plugins/nereus-game/skills/asset/SKILL.md", "utf8");

  it("asset 스킬이 버전 고정·guarded·단계 절차·꺼짐 시 건너뛰기를 적는다", () => {
    expect(body).toContain("rust-blender-mcp");
    expect(body).toContain("v0.5.5");
    expect(body).toContain("--exec guarded");
    expect(body).toMatch(/1 단위 = 1 m/);
    expect(body).toContain("measure action=check profile=game");
    expect(body).toContain("desktop-blender status");
    expect(body).toMatch(/건너뛰고/);
  });

  it("문서가 말하는 도구 이름이 모두 실제 21개 도구 안에 있다", () => {
    const tools = new Set("scene inspect look measure object set modifier mesh_edit material nodes uv bake assets animate stage render file undo session exec batch".split(" "));
    expect(tools.size).toBe(21);
    const section = body.slice(body.indexOf("### 1.1"), body.indexOf("## 2. 2D"));
    for (const m of section.matchAll(/`([a-z_]+)(?: [a-z_]+=[^`]*)?`/g)) {
      const name = m[1];
      if (["object", "scene", "inspect", "measure", "mesh_edit", "modifier", "set", "material", "uv", "look", "stage", "render", "file", "undo", "batch", "session", "assets"].includes(name)) {
        expect(tools.has(name)).toBe(true);
      }
    }
  });
});

describe("게임 에셋 선정", () => {
  const { routes: extraRoutes } = loadExtensions({ readJson, records });
  const skills = (prompt: string) => routePrompt(prompt, { extraRoutes }).map(h => h.skill);
  const readSkill = (name: string) => fs.readFileSync(`plugins/nereus-game/skills/${name}/SKILL.md`, "utf8");
  const asset = readSkill("asset");

  it.each(["3D 게임 미술 개선", "게임 소스 재사용"])("%s에서 선정 절차를 안내한다", prompt => {
    expect(skills(prompt)).toContain("nereus-game:asset");
  });

  it.each([["2D 게임 착수", "unity"], ["3D 게임 개발 시작", "craft"]])("%s에서 기존 엔진과 제작 절차를 거친다", (prompt, skill) => {
    expect(skills(prompt)).toContain("nereus-game:" + skill);
    expect(readSkill(skill)).toContain("nereus-game:asset");
  });

  it.each(["비게임 소스 재사용", "앱 미술 개선", "웹 소스 재사용", "게임 입력 버그 수정", "Unity Asset Store 가격표 번역"])("%s에 선정을 추가하지 않는다", prompt => {
    expect(skills(prompt)).not.toContain("nereus-game:asset");
  });

  it("슬라이스 계획에서 목표를 정하고 보유 자료를 먼저 본다", () => {
    expect(readSkill("craft")).toContain("nereus-game:asset");
    expect(asset).toMatch(/보유.*먼저[\s\S]*Patch 에셋 라이브러리/);
    expect(asset).toMatch(/입력 버그.*생략/);
  });

  it("부분 라이선스와 미승인 구매를 보류한다", () => {
    expect(asset).toMatch(/한정 무료.*종료.*취득 후/);
    expect(asset).toMatch(/코드.*음원.*각각.*상업 이용.*불명확.*보류/);
    expect(asset).toMatch(/Unity Asset Store.*itch\.io.*오너 승인 전.*구매 금지/);
  });

  it("VARCO 조건 하나만 빠져도 후보에서 제외한다", () => {
    expect(asset).toMatch(/VARCO 3D MCP.*연결.*권리.*비용.*전송 승인.*하나라도.*제외/);
  });

  it("모의 결과로 확대하지 않고 전후 실측과 출처를 남긴다", () => {
    expect(asset).toMatch(/대표 장면.*기기.*카메라.*입력.*실제 플레이/);
    expect(asset).toMatch(/첫 로딩.*전송량.*p95/);
    expect(asset).toMatch(/모의.*보류/);
    expect(asset).toMatch(/docs\/assets.md.*제작자.*URL.*전후.*탈락/);
    expect(asset).toMatch(/재사용.*권한을 다시 확인/);
  });
});
