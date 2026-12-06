import { expect, it } from "vitest";
import { readFileSync } from "node:fs";

const skills = "plugins/nereus/skills";
const read = (file: string) => readFileSync(file, "utf8");

it("design의 선택형 레퍼런스 절차는 빌더 분류와 후보 생성 뒤 direction 앞에 연결된다", () => {
  const skill = read(`${skills}/design/SKILL.md`);
  const optional = skill.indexOf("references/reference-style.md");
  expect(optional).toBeGreaterThan(skill.indexOf("page-kind.mjs"));
  expect(optional).toBeGreaterThan(skill.indexOf("### 0. generate"));
  expect(optional).toBeLessThan(skill.indexOf("### 1. direction"));
  expect(skill).toContain("레퍼런스가 없으면 이 절차를 건너뛴다");
  expect(skill).toContain("빌더와 무관하게 direction 전에 진행한다");
  expect(read(`${skills}/design/references/reference-style.md`)).toContain("브리프 본문과 `--ref-image`로 전달한 레퍼런스 PNG");
});

it("spec의 shape 진입도 같은 선택형 레퍼런스 절차를 참조한다", () => {
  const skill = read(`${skills}/spec/SKILL.md`);
  expect(skill).toMatch(/레퍼런스가 명시된 경우에만[^\n]+\.\.\/design\/references\/reference-style\.md/);
  expect(skill.indexOf("reference-style.md")).toBeLessThan(skill.indexOf("impeccable 스킬 `shape"));
});
