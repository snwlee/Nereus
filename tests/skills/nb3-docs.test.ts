import { expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { routePrompt } from "../../plugins/nereus/hooks/scripts/lib/router.mjs";

const read = (f: string) => readFileSync(f, "utf8");
const image = read("plugins/nereus/skills/image/SKILL.md");
const design = read("plugins/nereus/skills/design/SKILL.md");
const EX = "plugins/nereus/skills/image/examples";

it("image 는 무료 웹 가능/API 전용 구분과 유료 게이트 규칙을 문서에 둔다", () => {
  for (const t of ["투명 배경 PNG", "객체 단위 편집", "캐릭터 일관성", "API 전용", "gemini-nano-banana-3", "--approve-usd", "CredStore", "매 생성 전", "키가 없으면 건너뛰고"]) {
    expect(image).toContain(t);
  }
  // 무료 경로를 유료로 돌리지 않는다는 기존 원칙이 유지된다
  expect(image).toContain("무료 이미지 경로를 유료로 바꾸지 않는다");
});

it("image 문서의 예제 링크는 실제 파일이다", () => {
  const dir = "plugins/nereus/skills/image";
  const links = [...image.matchAll(/\]\((examples\/[^)]+)\)/g)].map((m) => m[1]);
  expect(links.length).toBe(3);
  for (const l of links) expect(existsSync(resolve(dir, l))).toBe(true);
});

it("투명 예제는 진짜 RGBA PNG 이고 편집 전후는 같은 크기다", () => {
  const ihdr = (f: string) => { const b = readFileSync(`${EX}/${f}`); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25] }; };
  expect(ihdr("nb3-web-transparent.png").colorType).toBe(6); // RGBA
  const a = ihdr("nb3-web-edit-before.png"), b = ihdr("nb3-web-edit-after.png");
  expect([a.w, a.h]).toEqual([b.w, b.h]);
});

it("design 의 에셋 단계가 image 의 투명·SVG 경로를 가리키고 기존 단계는 그대로다", () => {
  const at = design.indexOf("### 에셋·아이콘 단계");
  expect(at).toBeGreaterThan(design.indexOf("references/final-tuning.md"));
  expect(at).toBeLessThan(design.indexOf("### 현황 확인"));
  expect(design).toContain("nereus:image");
  expect(design).toContain("비용 승인");
});

it("라우터: 투명 배경·객체 편집·SVG 요청은 image 로, 순수 코드 요청은 아니다", () => {
  const skills = (t: string) => routePrompt(t).map((h) => h.skill);
  for (const t of ["투명 배경 PNG 로 로고 뽑아줘", "나노 바나나로 이미지 편집해줘", "svg 출력으로 아이콘 만들어", "누끼 따줘"]) {
    expect(skills(t)).toContain("nereus:image");
  }
  expect(skills("API 응답을 파싱해")).not.toContain("nereus:image");
});
