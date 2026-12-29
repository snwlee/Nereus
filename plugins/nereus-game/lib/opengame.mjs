// OpenGame GCD 공개 API. 검색은 메타데이터만, 취득은 게임별 비공개 임시 폴더만.
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readCliInput } from "./cli-input.mjs";

const origin = "https://characters.opengame.io";
const terms = "https://raw.githubusercontent.com/opengamehq/game-character-database/main/LICENSE.md";
const license = "Free to use in your own games, including games you sell, with no credit needed. Do not redistribute the characters or animations, even for free, and do not include them in a package, library or asset pack. License: https://github.com/opengamehq/game-character-database/blob/main/LICENSE.md";
const hash = data => createHash("sha256").update(Buffer.from(data)).digest("hex");
const validId = id => typeof id === "string" && /^[a-z0-9][a-z0-9_-]{0,119}$/.test(id) && id !== "all";
const keyword = q => typeof q === "string" && q.trim() && q.length <= 80;
function requireValue(ok, reason) {
  if (!ok) throw new Error(reason);
}

function file(id, url, bytes, ext) {
  const folder = ext === "zip" ? "f" : "a";
  requireValue(validId(id) && typeof url === "string" && url.startsWith(origin + "/" + folder + "/")
    && new RegExp("^/" + folder + "/" + id + "\\.[a-f0-9]+\\." + ext + "$").test(new URL(url).pathname)
    && Number.isSafeInteger(bytes) && bytes > 0 && bytes <= 64 * 1024 ** 2, "파일 주소 또는 크기 확인 필요");
  return { id, name: id + "." + ext, url, bytes };
}

export async function openGame(plan, get = fetch) {
  const { character, motions = [], selection } = plan;
  requireValue(plan.use === "own-game" && plan.ownedGap === true && plan.rig === "mixamo-humanoid",
    "자체 게임의 보유품 부족분과 Mixamo 휴머노이드 리그 확인 필요");
  requireValue(Array.isArray(motions) && motions.length <= 8 && motions.every(keyword)
    && (character || motions.length), "캐릭터 또는 동작 검색어 필요");

  async function request(url) {
    const response = await get(url, { redirect: "error", signal: AbortSignal.timeout(30000) });
    requireValue(response.ok, "OpenGame HTTP " + response.status);
    return response;
  }
  async function api(path, params) {
    const query = params ? "?" + new URLSearchParams({ ...params, limit: "3" }) : "";
    const data = await (await request(origin + "/v1/" + path + query)).json();
    if (params) requireValue(Array.isArray(data.results) && data.results.length, "검색 결과 없음");
    if (path !== "animations" || data.license !== undefined)
      requireValue(data.license === license, "이용 조건 재검토 필요");
    return data;
  }

  const characters = [];
  if (character) {
    const { q, genre, style, role } = character;
    requireValue(keyword(q) && [genre, style, role].every(validId), "기획·장르·스타일·역할 필요");
    const list = await api("characters", { q, genre, style, role, sort: "best" });
    for (const { id } of list.results.slice(0, 3)) {
      requireValue(validId(id), "모델 ID 오류");
      const item = await api("characters/" + id);
      const { skeleton, triangles } = item.model;
      if (item.id !== id || skeleton !== "humanoid, Mixamo bone names") continue;
      requireValue(Number.isSafeInteger(triangles) && triangles > 0, "삼각형 수 확인 필요");
      characters.push({ ...file(id, item.fbx.zip, item.fbx.bytes, "zip"), skeleton, triangles,
        styles: item.art_styles, roles: item.roles, genres: item.genres, page: "https://opengame.io/gcd/" + id });
    }
    requireValue(characters.length, "호환 모델 없음");
    characters.sort((a, b) => a.bytes - b.bytes || a.triangles - b.triangles);
  }
  const animations = [];
  for (const q of new Set(motions)) {
    const list = await api("animations", { q });
    for (const a of list.results.slice(0, 3)) {
      animations.push({ ...file(a.id, a.fbx, a.fbx_bytes, "fbx"), q, group: a.group, seconds: a.seconds, loops: a.loops });
    }
  }
  if (selection === undefined) return { characters, animations, license, terms };

  const { model, clips = [], reviewedLicense } = selection;
  requireValue(Array.isArray(clips) && clips.length <= 8 && new Set(clips).size === clips.length, "동작 선택 오류");
  const files = [...(model === undefined ? [] : [characters.find(c => c.id === model)]),
    ...clips.map(id => animations.find(a => a.id === id))];
  requireValue(files.length && files.every(Boolean), "검색 후보 중 필요한 파일만 선택");
  requireValue(hash(await (await request(terms)).arrayBuffer()) === reviewedLicense, "검토한 약관과 불일치");

  const directory = await mkdtemp(join(tmpdir(), "opengame-"));
  try {
    const records = [];
    for (const f of files) {
      const response = await request(f.url);
      const data = Buffer.alloc(f.bytes);
      let offset = 0;
      for await (const chunk of response.body) {
        requireValue(offset + chunk.length <= f.bytes, "파일 크기 초과");
        data.set(chunk, offset);
        offset += chunk.length;
      }
      requireValue(offset === f.bytes, "파일 전송 미완료");
      await writeFile(join(directory, f.name), data, { flag: "wx", mode: 0o600 });
      records.push({ ...f, sha256: hash(data) });
    }
    const manifest = { provider: "OpenGame GCD", acquired: new Date().toISOString(), license, terms, reviewedLicense, files: records };
    await writeFile(join(directory, "manifest.json"), JSON.stringify(manifest, null, 2), { mode: 0o600 });
    return { directory, manifest };
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(await openGame(readCliInput()), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
