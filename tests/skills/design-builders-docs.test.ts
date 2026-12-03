import { it, expect } from "vitest";
import fs from "node:fs";
import { ROUTES } from "../../plugins/nereus/hooks/scripts/lib/router.mjs";
import { CURATED, curatedConflicts } from "../../plugins/nereus/hooks/scripts/lib/plugin-curated.mjs";
const read = (p: string) => fs.readFileSync(p, "utf8");
it("design 문구", () => {
  const s = read("plugins/nereus/skills/design/SKILL.md");
  for (const t of ['node "${CLAUDE_PLUGIN_ROOT}/skills/design/scripts/page-kind.mjs"', "builder 가 default 면 taste-skill 을 부르지 않는다", "taste-skill `gate.mjs` 통과는 완료 조건이 아니다", "--fallback", "builder-log.jsonl", "kind 와 signals 를 한 줄로 알린다", "page-kind.mjs 가 실패하면 default"]) expect(s).toContain(t);
});
it("setup 문구", () => {
  const s = read("plugins/nereus/skills/setup/SKILL.md");
  for (const t of ["claude plugin marketplace add Leonxlnx/taste-skill", "claude plugin install taste-skill@taste-skill --scope project", "Node 22+", 'skills/design/scripts/page-kind.mjs" --setup', "사용자 승인 뒤 실행"]) expect(s).toContain(t);
  expect(s.indexOf("- taste-skill(")).toBeGreaterThan(s.indexOf("- impeccable:"));
});
it("라우터 문구", () => expect(ROUTES.find((r) => r.skill === "nereus:design")!.why).toContain("taste-skill 은 랜딩일 때만"));
it("doctor 정본", () => {
  const hits = curatedConflicts([{ name: "taste-skill@taste-skill", version: "2.5.1", enabled: true }, { name: "nereus@nereus", version: "0.33.0", enabled: true }], "global").filter((c: any) => c.kind === "trigger-overlap");
  expect(hits).toHaveLength(1); expect(hits[0].severity).toBe("MEDIUM");
  expect(CURATED.find((c) => c.kind === "trigger-overlap")!.pair).toEqual(["taste-skill", "nereus"]);
});
it("doctor 사본 마켓", () => {
  const hits = curatedConflicts([{ name: "taste-skill@copycat", version: "9", enabled: true }, { name: "nereus@nereus", version: "0.33.0", enabled: true }], "global").filter((c: any) => c.kind === "trigger-overlap");
  expect(hits).toHaveLength(1);
});
it("doctor description", () => expect(read("plugins/nereus/skills/doctor/SKILL.md").split("\n")[2]).toContain("trigger-overlap"));
it("버전 일치·상향", () => {
  const v = JSON.parse(read("plugins/nereus/.claude-plugin/plugin.json")).version;
  const m = JSON.parse(read(".claude-plugin/marketplace.json")).plugins.find((p: any) => p.name === "nereus");
  expect(m.version).toBe(v);
  expect(v).not.toBe("0.32.5");
});
