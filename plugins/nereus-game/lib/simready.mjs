// NVIDIA 원본의 권리와 CodePawl 변환본의 비용을 대조한다. USD 폴더 동기화 금지.
import { hash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readCliInput } from "./cli-input.mjs";

const hub = "https://huggingface.co";
const original = "nvidia/simready-assets";
const conversion = "codepawl/simready-glb";
const licenseHash = "9ba9550ad48438d0836ddab3da480b3b69ffa0aac7b7878b5a0039e7ab429411";
const metrics = ["bytes", "triangles", "textures", "largestTextureEdge", "drawCalls"];
function check(ok, reason) {
  if (!ok) throw new Error(reason);
}

async function read(get, address, limit, hops = 0) {
  const response = await get(address, { redirect: "manual", signal: AbortSignal.timeout(30000) });
  if ([301, 302, 303, 307, 308].includes(response.status)) {
    await response.body?.cancel();
    const next = new URL(response.headers.get("location") || "", address);
    check(
      hops < 4 &&
        next.protocol === "https:" &&
        !next.username &&
        !next.password &&
        !next.port &&
        (next.origin === hub || next.hostname.endsWith(".cdn.hf.co")),
      "허용되지 않은 리디렉션",
    );
    return read(get, next.href, limit, hops + 1);
  }
  check(response.status === 200, "SimReady HTTP " + response.status);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    check(size <= limit, "파일 크기 초과");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function checkEmbedded(data) {
  check(
    data.length >= 32 &&
      data.toString("ascii", 0, 4) === "glTF" &&
      data.readUInt32LE(4) === 2 &&
      data.readUInt32LE(8) === data.length &&
      data.readUInt32LE(16) === 0x4e4f534a,
    "GLB 헤더 오류",
  );
  const end = 20 + data.readUInt32LE(12);
  check(
    end % 4 === 0 &&
      end + 8 <= data.length &&
      data.readUInt32LE(end + 4) === 0x004e4942 &&
      end + 8 + data.readUInt32LE(end) === data.length,
    "내장 BIN 필요",
  );
  const doc = JSON.parse(data.toString("utf8", 20, end), (key, value) => {
    check(key.toLowerCase() !== "uri", "외부 의존 파일 금지");
    return value;
  });
  check(
    doc.asset?.version === "2.0" &&
      Array.isArray(doc.buffers) &&
      doc.buffers.slice(1).every((b) => b.extensions?.EXT_meshopt_compression?.fallback === true) &&
      doc.buffers[0].byteLength > 0 &&
      doc.buffers[0].byteLength <= data.readUInt32LE(end),
    "내장 버퍼 확인 필요",
  );
}

export async function simReady(plan, get = fetch) {
  const { q, role, style, budget, selection } = plan;
  check(
    plan.use === "own-game" &&
      plan.ownedGap === true &&
      style === "realistic" &&
      ["prop", "environment"].includes(role),
    "게임용 실사 소품·환경 부족분만 지원",
  );
  check(
    typeof q === "string" &&
      /^[a-z0-9_-]{2,80}$/i.test(q) &&
      metrics.every((k) => Number.isSafeInteger(budget?.[k]) && budget[k] > 0),
    "검색어와 예산 필요",
  );
  const json = async (url) => JSON.parse((await read(get, url, 65536)).toString());
  async function revision(repo) {
    const { sha, tags } = await json(hub + "/api/datasets/" + repo + "?expand=sha&expand=tags");
    check(
      /^[a-f0-9]{40}$/.test(sha) &&
        Array.isArray(tags) &&
        tags.filter((t) => t.startsWith("license:")).join() === "license:cc-by-4.0",
      "저장소 권리 확인 필요",
    );
    return sha;
  }
  const versions = { original: await revision(original), conversion: await revision(conversion) };
  const source = hub + "/datasets/" + original;
  const converted = hub + "/datasets/" + conversion;
  const raw = converted + "/raw/" + versions.conversion + "/";
  const rows = await read(get, raw + "manifest.jsonl", 4 * 1024 ** 2);
  const candidates = rows
    .toString()
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .filter(
      ({ asset, license, optimized: m }) =>
        typeof asset === "string" &&
        /^[a-z0-9_-]{1,150}$/i.test(asset) &&
        asset.toLowerCase().includes(q.toLowerCase()) &&
        license === "CC-BY-4.0" &&
        metrics.every(
          (k) => Number.isSafeInteger(m?.[k]) && m[k] >= (k === "textures" ? 0 : 1) && m[k] <= budget[k],
        ) &&
        m.bytes <= 64 * 1024 ** 2,
    )
    .sort((a, b) => a.optimized.bytes - b.optimized.bytes)
    .slice(0, 3)
    .map(({ asset, optimized }) => ({
      asset,
      optimized,
      source: source + "/tree/" + versions.original + "/" + asset,
      preview: converted + "/resolve/" + versions.conversion + "/thumbs/" + asset + ".webp",
    }));
  check(candidates.length, "예산 안의 검색 결과 없음");
  if (selection === undefined) return { versions, role, style, candidates, rights: "pending" };
  const item = candidates.find((c) => c.asset === selection.model);
  check(
    item &&
      selection.rightsReviewed === true &&
      selection.visualFit === true &&
      selection.original === versions.original &&
      selection.conversion === versions.conversion,
    "선택·버전·권리 재검토 필요",
  );
  const folder = source + "/raw/" + versions.original + "/" + item.asset + "/";
  const pkg = await json(folder + "com.nvidia.simready.packaging.json");
  const terms = folder + ".metadata/LICENSE.txt";
  check(
    pkg.license === "CC-BY-4.0" &&
      typeof pkg.package_id === "string" &&
      pkg.package_id &&
      hash("sha256", await read(get, terms, 65536)) === licenseHash,
    "원본 약관 재검토 필요",
  );
  const name = item.asset + ".glb";
  const pointer = (await read(get, raw + "glb/" + name, 1024)).toString();
  const match = /^version https:\/\/git-lfs.github.com\/spec\/v1\noid sha256:([a-f0-9]{64})\nsize (\d+)\n?$/.exec(
    pointer,
  );
  const { bytes } = item.optimized;
  check(match && Number(match[2]) === bytes, "LFS 크기 불일치");
  const url = converted + "/resolve/" + versions.conversion + "/glb/" + name;
  const data = await read(get, url, bytes);
  check(data.length === bytes && hash("sha256", data) === match[1], "GLB 전송 또는 해시 오류");
  checkEmbedded(data);
  const license = "https://creativecommons.org/licenses/by/4.0/";
  const credit =
    item.asset +
    " — NVIDIA SimReady (" +
    item.source +
    "), CC BY 4.0 (" +
    license +
    "). Converted and compressed by CodePawl (" +
    url +
    ").";
  const manifest = {
    ...item,
    versions,
    role,
    style,
    budget,
    packageId: pkg.package_id,
    url,
    sha256: match[1],
    author: "NVIDIA",
    terms,
    licenseHash,
    license,
    credit,
    acquired: new Date().toISOString(),
  };
  const directory = await mkdtemp(join(tmpdir(), "simready-"));
  try {
    await writeFile(join(directory, name), data, { flag: "wx", mode: 0o600 });
    await writeFile(join(directory, "manifest.json"), JSON.stringify(manifest, null, 2), {
      flag: "wx",
      mode: 0o600,
    });
    return { directory, manifest };
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(JSON.stringify(await simReady(readCliInput()), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
