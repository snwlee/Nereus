import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { handle } from "../../plugins/nereus/hooks/scripts/skill-router.mjs";

const read = (p: string) => readFileSync(`plugins/nereus/${p}`, "utf8");
const store = () => { let s = ""; return { readSeen: () => s, writeSeen: (x: string) => { s = x; } }; };

describe("nereus:seo AI 검색 점검", () => {
  const skill = read("skills/seo/SKILL.md");
  it("트리거 문구와 8번 항목이 있고 기존 7항목은 남아 있다", () => {
    for (const t of ["GEO", "AEO", "AI 검색", "llms.txt"]) expect(skill.split("---")[1]).toContain(t);
    for (const n of ["1. **크롤링**", "7. **키워드**", "8. **AI 검색"]) expect(skill).toContain(n);
  });
  it("봇·llms.txt 미확정·결정적/판단 표시·JS 없는 본문을 다룬다", () => {
    for (const t of ["OAI-SearchBot", "GPTBot", "PerplexityBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "표준 미확정", "[결정적]", "[판단]", "curl -s"]) expect(skill).toContain(t);
  });
  it("references 에 공식 문서 링크가 있다", () => {
    const ref = read("skills/seo/references/ai-search.md");
    for (const u of ["developers.openai.com/api/docs/bots", "docs.perplexity.ai/guides/bots", "support.claude.com", "developers.google.com/search/docs/appearance/ai-features"]) expect(ref).toContain(u);
  });
  it("에이전트·NOTICE·라이선스가 맞춰져 있다", () => {
    expect(read("agents/seo.md")).toContain("llms.txt");
    expect(read("NOTICE")).toContain("onvoyage-ai/gtm-engineer-skills");
    expect(read("LICENSES/MIT-gtm-engineer-skills.txt")).toContain("OnVoyage AI");
  });
  it("라우터가 GEO·AEO·AI 검색·llms.txt 를 seo 로 보낸다", () => {
    for (const [i, prompt] of ["GEO 점검해줘", "AEO 최적화", "AI 검색 노출 확인", "llms.txt 만들어줘"].entries()) {
      const out = handle({ cwd: "/r", session_id: `g${i}`, prompt }, store())!;
      expect(out.hookSpecificOutput.additionalContext).toContain("nereus:seo");
    }
  });
  it("감사 스크립트는 구문이 맞고 도움말이 나온다", () => {
    const out = execFileSync("node", ["plugins/nereus/skills/seo/scripts/aeo-audit.mjs", "https://example.com", "--help"], { encoding: "utf8" });
    expect(out).toContain("Usage");
  });
});
