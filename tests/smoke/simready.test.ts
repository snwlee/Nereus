import { expect, it, vi } from "vitest";
import { readFileSync, rmSync } from "node:fs";
import { hash } from "node:crypto";
import { simReady } from "../../plugins/nereus-game/lib/simready.mjs";

vi.mock("node:crypto", async (importOriginal) => {
  const crypto = await importOriginal<typeof import("node:crypto")>();
  return {
    ...crypto,
    hash: (alg, data) =>
      data.toString() === "reviewed"
        ? "9ba9550ad48438d0836ddab3da480b3b69ffa0aac7b7878b5a0039e7ab429411"
        : crypto.hash(alg, data),
  };
});
const model = "crate_a01";
const budget = { bytes: 1000, triangles: 100, textures: 4, largestTextureEdge: 512, drawCalls: 3 };
const plan = { use: "own-game", ownedGap: true, style: "realistic", role: "prop", q: "crate", budget };
const sha = "a".repeat(40);
const selection = { model, original: sha, conversion: sha, rightsReviewed: true, visualFit: true };
function mock(change = "") {
  const json = Buffer.from(
    JSON.stringify({
      asset: { version: "2.0" },
      buffers:
        change === "meshopt"
          ? [{ byteLength: 4 }, { byteLength: 8, extensions: { EXT_meshopt_compression: { fallback: true } } }]
          : [{ byteLength: 4 }],
      images: change === "external" ? [{ uri: "../x" }] : [],
    }).padEnd(256),
  );
  const glb = Buffer.alloc(288);
  glb.write("glTF");
  [2, 288, 256, 0x4e4f534a].forEach((v, i) => glb.writeUInt32LE(v, 4 + i * 4));
  json.copy(glb, 20);
  glb.writeUInt32LE(4, 276);
  glb.write("BIN", 280);
  return vi.fn(async (url: string, options?: RequestInit) => {
    if (url.includes("/api/")) return Response.json({ sha, tags: ["license:cc-by-4.0"] });
    if (url.endsWith("manifest.jsonl"))
      return new Response(
        JSON.stringify({ asset: model, license: "CC-BY-4.0", optimized: { ...budget, bytes: 288 } }),
      );
    if (url.endsWith("packaging.json"))
      return Response.json({ license: change === "rights" ? "unknown" : "CC-BY-4.0", package_id: "pkg" });
    if (url.endsWith("LICENSE.txt")) return new Response(change === "terms" ? "changed" : "reviewed");
    if (options?.method === "HEAD") {
      const oid =
        change === "git" ? hash("sha1", Buffer.concat([Buffer.from("blob 288\0"), glb])) : hash("sha256", glb);
      return new Response(null, {
        status: 307,
        headers: {
          "x-repo-commit": change === "revision" ? "b".repeat(40) : sha,
          "x-linked-size": change === "size" ? "289" : "288",
          "x-linked-etag": '"' + (change === "corrupt" ? "0".repeat(64) : oid) + '"',
        },
      });
    }
    return new Response(change === "short" ? glb.subarray(0, 130) : glb);
  });
}
it.each(["plain", "meshopt", "git"])("searches metadata then takes only the reviewed prop %s", async (kind) => {
  const get = mock(kind);
  expect((await simReady(plan, get)).candidates[0].asset).toBe(model);
  const files = () => get.mock.calls.filter(([url, opts]) => opts?.method !== "HEAD" && url.endsWith(".glb"));
  expect(files()).toHaveLength(0);
  const { directory } = await simReady({ ...plan, selection }, get);
  try {
    expect(files()).toHaveLength(1);
    expect(files()[0][0]).toContain("/" + sha + "/glb/" + model + ".glb");
    expect(readFileSync(directory + "/manifest.json", "utf8")).toContain("NVIDIA");
  } finally {
    rmSync(directory, { recursive: true });
  }
});
it.each(["rights", "terms", "external", "short", "size", "revision", "corrupt"])("rejects %s", async (change) => {
  const get = mock(change);
  await expect(simReady({ ...plan, selection }, get)).rejects.toThrow();
  if (["size", "revision"].includes(change))
    expect(get.mock.calls.some(([u, o]) => u.endsWith(".glb") && o?.method !== "HEAD")).toBe(false);
  if (["rights", "terms"].includes(change))
    expect(get.mock.calls.some(([u]) => u.includes("/resolve/") && u.endsWith(".glb"))).toBe(false);
});
it.each([{ use: "site" }, { ownedGap: false }, { style: "pixel" }, { role: "character" }])(
  "guards game scope %j",
  async (patch) => {
    const get = mock();
    await expect(simReady({ ...plan, ...patch }, get)).rejects.toThrow();
    expect(get).not.toHaveBeenCalled();
  },
);
it.each(Object.keys(budget))("requires %s budget", async (key) => {
  await expect(simReady({ ...plan, budget: { ...budget, [key]: 1 } }, mock())).rejects.toThrow();
});
it.each([{ model: "../crate" }, { visualFit: false }, { rightsReviewed: false }, { conversion: "b".repeat(40) }])(
  "blocks unreviewed selection %j",
  async (patch) => {
    const get = mock();
    await expect(simReady({ ...plan, selection: { ...selection, ...patch } }, get)).rejects.toThrow();
    expect(get.mock.calls.some(([url]) => url.endsWith(".glb"))).toBe(false);
  },
);
it("never follows a foreign redirect", async () => {
  const get = vi.fn(async () => Response.redirect("https://invalid.example/"));
  await expect(simReady(plan, get)).rejects.toThrow();
  expect(get).toHaveBeenCalledTimes(1);
});
it("routes the two sources through the game workflow", () => {
  const skill = (id: string) => readFileSync("plugins/nereus-game/skills/" + id + "/SKILL.md", "utf8");
  expect(skill("asset")).toMatch(/OpenGame GCD[\s\S]*SimReady[\s\S]*simready.mjs[\s\S]*CC BY 4.0/);
  expect(skill("unity")).toMatch(/SimReady.*Blender.*Profiler/);
});
