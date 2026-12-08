import { expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const read = (file: string) => readFileSync(file, "utf8");
const skill = read("plugins/nereus/skills/design/SKILL.md");
const ref = read("plugins/nereus/skills/design/references/final-tuning.md");

it("design은 조건이 맞을 때만 켜지는 선택 단계로 미세조정을 현황 확인 앞에 연결한다", () => {
  const at = skill.indexOf("references/final-tuning.md");
  expect(at).toBeGreaterThan(skill.indexOf("### 2. visual"));
  expect(at).toBeLessThan(skill.indexOf("### 현황 확인"));
  expect(skill).toContain("조건이 없으면 이 절차를 건너뛴다");
  // 기존 흐름은 그대로 남아 있다
  expect(skill).toContain("references/reference-style.md");
  expect(skill).toContain("### 1. direction");
});

it("경로 A: impeccable live 의 조절값 종류·상한·주석·carbonize 를 절차에 둔다", () => {
  for (const t of ["어색하다", "2회 이상", "reference/live.md", "range", "steps", "toggle", "최대 4개", "comments", "strokes", "carbonize", "live-complete"]) {
    expect(ref).toContain(t);
  }
});

it("경로 B: DOM 밖 결과물은 개발 전용 임시 패널 2~6개 값, 상수화, 프로덕션 제외", () => {
  for (const t of ["three.js", "canvas", "2~6개", "개발 서버에서만", "상수로 굳히고", "프로덕션 빌드"]) {
    expect(ref).toContain(t);
  }
});

it("threejs 스킬은 규칙을 복제하지 않고 design 경로 B 만 가리킨다", () => {
  const three = read("plugins/nereus-3d/skills/threejs/SKILL.md");
  expect(three).toContain("nereus:design");
  expect(three).toContain("references/final-tuning.md");
  expect(three).not.toContain("range");
});

it("예제 패널은 개발 호스트에서만 만들어지고 값은 한 객체로 모은다", () => {
  const demo = read("plugins/nereus/skills/design/assets/final-tuning-demo-panel.html");
  expect(demo).toContain("const tuning");
  expect(demo).toContain('"localhost"');
  expect(demo).not.toMatch(/<script src=/);
  expect(ref).toContain("final-tuning-demo-panel.html");
});

it("final-tuning 의 상대 링크는 실제 파일로 풀린다", () => {
  const dir = "plugins/nereus/skills/design/references";
  const links = [...ref.matchAll(/\]\(([^)#]+)\)/g)].map((m) => m[1]);
  expect(links.length).toBeGreaterThan(0);
  for (const l of links) expect(existsSync(resolve(dir, l))).toBe(true);
});

it("예제 스크립트는 문법 오류 없이 컴파일된다", () => {
  const demo = read("plugins/nereus/skills/design/assets/final-tuning-demo-panel.html");
  const code = demo.match(/<script>([\s\S]*?)<\/script>/)![1];
  expect(() => new Function(code)).not.toThrow();
});
