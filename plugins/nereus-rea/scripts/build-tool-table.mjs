// 실측 도구 덤프({tools:[{name, keys}]}) → 분류표 lib/rea-7.json.
//   node plugins/nereus-rea/scripts/build-tool-table.mjs tests/fixtures/rea/tools-7.0.0.json > plugins/nereus-rea/lib/rea-7.json
// 덤프는 probe-tools.mjs 가 만든다. 표를 손으로 고치면 tests/lib/rea-tools.test.ts 가 실패한다.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { classifyKey, isRuntimeTool } from "../lib/rea-tools.mjs";

/** @param {{server?:{version?:string}, tools:{name:string, keys:string[]}[]}} dump */
export function buildTable(dump) {
  const tools = {};
  for (const t of [...dump.tools].sort((a, b) => a.name.localeCompare(b.name))) {
    const keys = {};
    for (const k of [...t.keys].sort()) {
      const c = classifyKey(t.name, k);
      if (c !== "ignore") keys[k] = c;
    }
    tools[t.name] = { runtime: isRuntimeTool(t.name, t.keys), keys };
  }
  return { rea: dump.server?.version ?? "unknown", tools };
}

const direct = (() => { try { return fs.realpathSync(process.argv[1] ?? "") === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (direct) {
  const file = process.argv[2];
  if (!file) {
    process.stderr.write("사용법: build-tool-table.mjs <덤프.json>\n");
    process.exit(1);
  }
  process.stdout.write(JSON.stringify(buildTable(JSON.parse(fs.readFileSync(file, "utf8"))), null, 1) + "\n");
}
