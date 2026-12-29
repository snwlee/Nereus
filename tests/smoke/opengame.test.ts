import { expect, it, vi } from "vitest";
import { readFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { openGame } from "../../plugins/nereus-game/lib/opengame.mjs";

const plan = { use: "own-game", ownedGap: true, rig: "mixamo-humanoid",
  character: { q: "shop", style: "anime", genre: "fantasy-rpg", role: "npc-merchant" },
  motions: ["run"] };
const selection = { model: "shop", clips: ["run"], reviewedLicense: createHash("sha256").update("terms").digest("hex") };
const license = "Free to use in your own games, including games you sell, with no credit needed. Do not redistribute the characters or animations, even for free, and do not include them in a package, library or asset pack. License: https://github.com/opengamehq/game-character-database/blob/main/LICENSE.md";
const mock = (changes = {}) => vi.fn(async (url: string) => {
  const path = new URL(url).pathname;
  if (path.endsWith("LICENSE.md")) return new Response("terms");
  if (!path.startsWith("/v1/")) return new Response("abc");
  if (path.endsWith("/animations")) return Response.json({ results: [
    { id: "run", fbx: "https://characters.opengame.io/a/run.123.fbx", fbx_bytes: 3 },
  ] });
  if (path.endsWith("/characters")) return Response.json({ license, results: [{ id: "shop" }, { id: "other" }] });
  const id = path.split("/").pop();
  return Response.json({ id, license, model: { skeleton: "humanoid, Mixamo bone names", triangles: id === "shop" ? 8 : 5 },
    fbx: { zip: `https://characters.opengame.io/f/${id}.123.zip`, bytes: 3 }, ...changes });
});

it("보유품 부족분만 검색하고 같은 리그의 저비용 후보를 먼저 표시한다", async () => {
  const get = mock();
  const result = await openGame(plan, get);
  expect(result.characters.map(x => x.id)).toEqual(["other", "shop"]);
  expect(get.mock.calls[0][0]).toContain("role=npc-merchant");
  expect(get.mock.calls.every(([url]) => url.includes("/v1/"))).toBe(true);
});
it.each([{ use: "template" }, { use: "library" }, { use: "app" }, { ownedGap: false }, { rig: "generic" }])("대상 밖은 통신하지 않는다 %j", async change => {
  const get = mock();
  await expect(openGame({ ...plan, ...change, selection }, get)).rejects.toThrow();
  expect(get).not.toHaveBeenCalled();
});
it("빈 결과·장애·권리 불명·허용 외 URL·선택 오류는 다운로드 전에 중단한다", async () => {
  for (const get of [mock({ license: "unknown" }), mock({ fbx: { zip: "https://example.org/shop.zip", bytes: 3 } }),
    mock().mockResolvedValueOnce(Response.json({ license, results: [] })), mock().mockResolvedValueOnce(new Response(null, { status: 503 }))]) {
    await expect(openGame({ ...plan, selection }, get)).rejects.toThrow();
    expect(get.mock.calls.every(([url]) => !/\.(zip|fbx)/.test(url))).toBe(true);
  }
  for (const change of [{ reviewedLicense: "changed" }, { clips: ["all"] }, { model: "unknown" }])
    await expect(openGame({ ...plan, selection: { ...selection, ...change } }, mock())).rejects.toThrow();
});
it.each([selection, { ...selection, model: undefined }, { ...selection, clips: [] }])("선택한 파일과 취득 기록만 저장한다 %j", async choice => {
  const { directory } = await openGame({ ...plan, selection: choice }, mock());
  try {
    const record = JSON.parse(readFileSync(directory + "/manifest.json", "utf8"));
    expect(record.files.map(f => f.name)).toEqual([...(choice.model ? ["shop.zip"] : []), ...choice.clips.map(id => id + ".fbx")]);
    expect(record.license).toContain("LICENSE.md");
    for (const f of record.files) expect(readFileSync(directory + "/" + f.name, "utf8")).toBe("abc");
  } finally { rmSync(directory, { recursive: true }); }
});
it("리그가 다르거나 파일이 잘리면 보류한다", async () => {
  await expect(openGame(plan, mock({ model: { skeleton: "generic" } }))).rejects.toThrow("호환 모델 없음");
  const original = mock();
  const get = (url: string) => url.includes("/f/") ? Promise.resolve(new Response("ab")) : original(url);
  await expect(openGame({ ...plan, selection }, get)).rejects.toThrow("파일 전송 미완료");
});
it("선정부터 Unity 실기 검증까지 연결한다", () => {
  const skill = (name: string) => readFileSync("plugins/nereus-game/skills/" + name + "/SKILL.md", "utf8");
  expect(skill("asset")).toMatch(/보유.*먼저[\s\S]*opengame\.mjs[\s\S]*템플릿.*공용 라이브러리/);
  expect(skill("unity")).toMatch(/OpenGame[\s\S]*Humanoid[\s\S]*실제 플레이/);
});
