import { describe, it, expect } from "vitest";
import { companionVerdict, COMPANIONS } from "../../plugins/nereus/skills/montage/scripts/style-companions.mjs";

describe("montage-styles.companion", () => {
  it("lemo 는 허용", () => {
    expect(companionVerdict("lemo-opuscar", { commercial: true }).verdict).toBe("allow");
    expect(companionVerdict("Lemo Opuscar").verdict).toBe("allow");
  });
  it("onetake — 광고 차단, 비상업 지명만 조건부", () => {
    const ad = companionVerdict("onetake", { commercial: true, named: true });
    expect(ad.verdict).toBe("block");
    expect(ad.reason).toMatch(/PolyForm/);
    expect(companionVerdict("onetake", { commercial: false, named: true }).verdict).toBe("conditional");
    expect(companionVerdict("onetake", { commercial: false }).verdict).toBe("block");
  });
  it("collage — 키 없으면 차단, 있으면 조건부", () => {
    expect(companionVerdict("Collage B-roll", {}).verdict).toBe("block");
    const c = companionVerdict("collage_broll", { paidKey: true, commercial: true });
    expect(c.verdict).toBe("conditional");
    expect(c.reason).toMatch(/budget/);
  });
  it("claude animation base — 광고 차단(Clawd), 비상업 조건부", () => {
    expect(companionVerdict("claude-animation-base", { commercial: true }).reason).toMatch(/Clawd/);
    expect(companionVerdict("claude-animation-base", { commercial: true }).verdict).toBe("block");
    expect(companionVerdict("Claude Animation Base", { commercial: false }).verdict).toBe("conditional");
  });
  it("rea-video — 레퍼런스 분석은 허용, 리메이크 생성은 video-gate", () => {
    const r = companionVerdict("rea-video", { commercial: true });
    expect(r.verdict).toBe("allow");
    expect(r.reason).toMatch(/video-gate/);
    expect(companionVerdict("rea video").verdict).toBe("allow");
    expect(COMPANIONS["rea-video"].license).toMatch(/Apache/);
  });
  it("OmniVoice — 허용, 실존 인물 목소리 복제는 본인 동의", () => {
    const r = companionVerdict("omnivoice", { commercial: true });
    expect(r.verdict).toBe("allow");
    expect(r.reason).toMatch(/동의/);
  });
  it("fish-speech — 광고 차단(매출 기준 라이선스), 비상업 허용", () => {
    const ad = companionVerdict("fish-speech", { commercial: true });
    expect(ad.verdict).toBe("block");
    expect(ad.reason).toMatch(/500,000/);
    expect(companionVerdict("Fish Speech", { commercial: false }).verdict).toBe("allow");
  });
  it("text-to-lottie — 허용", () => {
    expect(companionVerdict("text-to-lottie", { commercial: true }).verdict).toBe("allow");
    expect(companionVerdict("lottie").verdict).toBe("allow");
  });
  it("미상은 차단, 저장소 기록", () => {
    expect(companionVerdict("something-else").verdict).toBe("block");
    expect(COMPANIONS["lemo-opuscar"].repo).toBe("https://github.com/lemomo-ai/lemo-opuscar");
    expect(COMPANIONS["onetake"].license).toMatch(/PolyForm/);
  });
});
