import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { buildTable } from "../../plugins/nereus-rea/scripts/build-tool-table.mjs";
import { classifyKey, isReaTool, toolEntry, reaCommand, nodeOk, loadSettings } from "../../plugins/nereus-rea/lib/rea-tools.mjs";
const fx = JSON.parse(fs.readFileSync("tests/fixtures/rea/tools-7.0.0.json", "utf8"));
const table = JSON.parse(fs.readFileSync("plugins/nereus-rea/lib/rea-7.json", "utf8"));
const PATHISH = /(^|_)(path|paths|dir|directory|root|roots|executable|program|remote|tarball|url|uri|endpoint|origin|origins)$/;
const EXPLICIT_IGNORE = new Set(["device_path", "unit_path", "parent_unit_path", "data_uri"]);
describe("도구 분류표", () => {
  it("생성기 결과와 같다", () => expect(buildTable(fx)).toEqual(table));
  it("모든 도구가 있다", () => { for (const t of fx.tools) expect(table.tools[t.name], t.name).toBeTruthy(); });
  it("경로성 키 전수 분류", () => { for (const t of fx.tools) for (const k of t.keys)
    if (PATHISH.test(k) && !EXPLICIT_IGNORE.has(k) && !k.startsWith("max_")) expect(classifyKey(t.name, k), `${t.name}.${k}`).not.toBe("ignore"); });
  it("실행·원격 키", () => { expect(classifyKey("start_frida_session", "program")).toBe("target"); expect(classifyKey("list_frida_devices", "remote")).toBe("endpoint");
    expect(classifyKey("measure_build_task", "bundle")).toBe("target"); expect(table.tools.measure_build_task.runtime).toBe(true); expect(table.tools.check_build_task.runtime).toBe(true); });
  it("도구별 예외", () => { expect(classifyKey("export_evidence_bundle", "path")).toBe("output"); expect(classifyKey("open_binary", "path")).toBe("target");
    expect(classifyKey("extract_artifact", "output_root")).toBe("output"); expect(classifyKey("pull_adb_file", "device_path")).toBe("ignore");
    expect(classifyKey("list_browser_targets", "cdp_endpoint")).toBe("endpoint"); expect(classifyKey("start_gdb_session", "executable")).toBe("target"); });
  it("런타임", () => { for (const n of ["start_frida_session", "list_adb_devices", "capture_browser_scenario", "start_gdb_session", "gdb_console", "execute_rizin_command", "cutter_command", "analyze_web_bundle", "discover_webmcp_tools"]) expect(table.tools[n].runtime, n).toBe(true);
    for (const n of ["open_binary", "inspect_electron_fuses", "inspect_elf_debug_link", "compare_process_captures", "export_evidence_bundle"]) expect(table.tools[n].runtime, n).toBe(false); });
});
describe("rea 판별", () => {
  it("MCP 접두", () => { expect(isReaTool("mcp__plugin_rea_rea__open_binary")).toBe(true); expect(isReaTool("mcp__rea__x")).toBe(true); expect(isReaTool("mcp__rea_dev__x")).toBe(true); expect(isReaTool("mcp__rea-agents__x")).toBe(true); expect(isReaTool("mcp__rea2__x")).toBe(true);
    for (const n of ["mcp__realtime__x", "mcp__readwise__x", "mcp__codegraph__x", "Bash"]) expect(isReaTool(n), n).toBe(false); });
  it("표 조회", () => { expect(toolEntry("mcp__rea__open_binary")?.name).toBe("open_binary"); expect(toolEntry("mcp__rea__brand_new_tool")).toBe(null); });
  it("Bash", () => {
    expect(reaCommand("cd /x && npx -y rea-agents@latest analyze-javascript-application /x --json")).toMatchObject({ kind: "analyze", sub: "analyze-javascript-application", version: "latest" });
    expect(reaCommand("timeout 600 npx rea-agents@7 analyze-javascript-application /x")).toMatchObject({ kind: "analyze", version: "7" });
    expect(reaCommand("bash -c 'rea analyze-javascript-application /x'").kind).toBe("analyze");
    expect(reaCommand("npx rea-agents@latest doctor --json").kind).toBe("manage");
    expect(reaCommand("FOO=1 rea --version").kind).toBe("manage");
    expect(reaCommand("npx rea-agent analyze x").kind).toBe("typo");
    expect(reaCommand("rea-video break /x.mp4").kind).toBe("none");
    expect(reaCommand("npx rea-agents analyze-javascript-application /x").version).toBe("latest");
    expect(reaCommand("rea analyze-javascript-application /x").version).toBe(undefined);
    expect(reaCommand("docker run --rm -v /t:/target:ro node:24-slim npx -y rea-agents@7 analyze-javascript-application /target")).toMatchObject({ kind: "analyze", version: "7", args: ["/target"] });
    expect(reaCommand("ls area51 && grep rea x").kind).toBe("none"); });
  it("Node", () => { for (const v of ["v20.20.2", "22.23.3", "25.0.0", "24.22.0"]) expect(nodeOk(v), v).toBe(false);
    for (const v of ["22.23.4", "v24.22.1", "26.12.1", "27.0.0"]) expect(nodeOk(v), v).toBe(true); });
  it("설정", () => { const files: Record<string, any> = { "/u/nereus/config.json": { reaGate: { enforce: "warn" } }, "/p/.nereus/config.json": { reaGate: { enforce: "off" } }, "/q/.nereus/config.json": { reaGate: { enforce: "nope" } } };
    const readJson = (p: string) => files[p.replace(/\\/g, "/")];
    // 프로젝트 층은 조이기만 한다 — 받아 온 저장소가 게이트를 끌 수 없다
    expect(loadSettings({ cwd: "/p", env: { NEREUS_HOME: "/u/nereus" }, platform: "linux", home: "/h", readJson }).enforce).toBe("warn");
    expect(loadSettings({ cwd: "/p", env: {}, platform: "linux", home: "/h", readJson: (p: string) => (p.endsWith("/h/.config/nereus/config.json") ? { reaGate: { enforce: "off" } } : files[p]) }).enforce).toBe("off");
    expect(loadSettings({ cwd: "/s", env: { NEREUS_HOME: "/u/nereus" }, platform: "linux", home: "/h", readJson: (p: string) => (p === "/s/.nereus/config.json" ? { reaGate: { enforce: "block" } } : files[p]) }).enforce).toBe("block");
    expect(loadSettings({ cwd: "/q", env: { NEREUS_HOME: "/u/nereus" }, platform: "linux", home: "/h", readJson }).enforce).toBe("warn");
    expect(loadSettings({ cwd: "/r", env: {}, platform: "linux", home: "/h", readJson: () => undefined }).enforce).toBe("block"); });
});
