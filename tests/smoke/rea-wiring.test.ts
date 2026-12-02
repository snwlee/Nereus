import { describe, it, expect } from "vitest";
import fs from "node:fs"; import path from "node:path"; import { spawnSync } from "node:child_process";
const ROOT = "plugins/nereus-rea";
const ext = () => JSON.parse(fs.readFileSync(`${ROOT}/nereus-extension.json`, "utf8"));
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
describe("nereus-rea 배선", () => {
  it("등재·버전 일치", () => { const mp = JSON.parse(fs.readFileSync(".claude-plugin/marketplace.json", "utf8"));
    const e = mp.plugins.find((p: any) => p.name === "nereus-rea"); const pj = JSON.parse(fs.readFileSync(`${ROOT}/.claude-plugin/plugin.json`, "utf8"));
    expect(e.version).toBe(pj.version); expect(e.source).toBe("./plugins/nereus-rea"); });
  it("공식 엔진 동반", () => expect(ext().companions.find((c: any) => c.id === "rea@rea").marketplace).toBe("morluto/rea"));
  it("라우트", () => { const re = new RegExp(ext().routes[0].re, "i");
    for (const w of ["분석", "역", "리버스", "rea-video 영상 만들어"]) expect(re.test(w), w).toBe(false);
    for (const w of ["이 앱 리버스 엔지니어링 해줘", "apk 디컴파일", "REA 로 뜯어봐", "역공학으로 기능 분석"]) expect(re.test(w), w).toBe(true); });
  it("플러그인 밖 import 금지", () => { const SPEC = /(?:^|\s)(?:import\s[^;]*?from\s*|import\s*\(\s*|require\s*\(\s*)["'`]([^"'`]+)["'`]/g;
    for (const f of walk(ROOT).filter((x) => x.endsWith(".mjs"))) for (const m of fs.readFileSync(f, "utf8").matchAll(SPEC)) {
      expect(path.resolve(path.dirname(f), m[1]).startsWith(path.resolve(ROOT)) || !m[1].startsWith("."), `${f} → ${m[1]}`).toBe(true);
      expect(m[1], `${f} → ${m[1]}`).not.toMatch(/nereus-(game|ads|l10n|3d)|nereus\/hooks/); } });
  it("라우트 스킬과 참고 문서가 있다", () => {
    expect(fs.existsSync("plugins/nereus-rea/skills/rea/SKILL.md")).toBe(true);
    const md = fs.readFileSync("plugins/nereus-rea/skills/rea/SKILL.md", "utf8");
    for (const ref of ["references/coverage.md", "references/reconstruct.md", "references/safety.md"]) { expect(md).toContain(ref); expect(fs.existsSync(`plugins/nereus-rea/skills/rea/${ref}`)).toBe(true); }
    for (const w of ["authz init", "reverse-engineer-anything", "nereus:montage", "parity verdict", "export_evidence_bundle", "rea-agents@7"]) expect(md, w).toContain(w);
    const probe = spawnSync(process.execPath, ["--check", "plugins/nereus-rea/scripts/probe-tools.mjs"]); expect(probe.status).toBe(0);
  });
});
