import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { routePrompt } from "../../plugins/nereus/hooks/scripts/lib/router.mjs";
import { execute } from "../../plugins/nereus/skills/noca/scripts/noca.mjs";

vi.mock("node:child_process", () => ({spawnSync: vi.fn()}));

it("routes explicit NOCA only", () => {
  const matches = (s: string) => routePrompt(s).some(r => r.skill === "nereus:noca");
  expect(matches("NOCA로 QA")).toBe(true);
  expect(matches("NOCA로 앱 창 조작해줘")).toBe(true);
  expect(matches("NVIDIA NOCA E2E")).toBe(true);
  for (const s of ["computer-use", "E2E", "NVIDIA", "innocase", "NOCA 문서 요약", "NOCA를 사용하지 말고 E2E", "NOCA 없이 QA", "do not use NOCA"]) expect(matches(s)).toBe(false);
});

const args = ["box", "qa-vm", "case-1", "Check empty cart"];
const approved = [...args, "run", "--isolated-test-only", "--approved", "--cost-approved"];
function mock() {
  const replies = [
    "noca 0.0.2 (commit: 0807956d52a0da2664259973ceb5d1e9122dd00f, built: date)",
    { vms: [{ id: "qa-vm", display_name: "qa-vm", kind: "multipass", status: "ready", linked_sandbox: "box" }] },
    { vm: "qa-vm", state: "running" },
    { bindings: [{sandbox_id: "box", vm_id: "qa-vm"}] },
    { sandbox: {id: "box", state: "ready", linked_vm: "qa-vm", interface: "regular", agent_runtime: "native", openshell_object_id: "id"} },
    "Started harness task case-1 in sandbox box",
  ];
  const spawn = vi.mocked(spawnSync).mockReset().mockImplementation(() => {
    const value = replies.shift();
    return {status: 0, stdout: typeof value === "string" ? value : JSON.stringify(value), stderr: "private", pid: 1, signal: null, output: []};
  });
  return {spawn, replies};
}
it("plans offline and refuses malformed or unapproved requests", () => {
  const {spawn} = mock();
  expect(execute(args)).toBe("dry-run");
  for (const invalid of [[], [...args,"run"], approved.slice(0,-1), [...approved,"x"], ["--all", ...approved.slice(1)], ["box","a,b",...approved.slice(2)]])
    expect(execute(invalid)).toBe("blocked-input");
  expect(spawn).not.toHaveBeenCalled();
});
it("checks without submission and starts exactly once without approval flags", () => {
  const check = mock();
  expect(execute([...args,"check"])).toBe("ready-unverified");
  expect(check.spawn).toHaveBeenCalledTimes(5);
  const {spawn} = mock();
  expect(execute(approved)).toBe("started-unverified");
  for (const [file, , options] of spawn.mock.calls) {
    expect(file).toBe("noca");
    expect(options).toMatchObject({shell: false, stdio: ["ignore", "pipe", "ignore"], timeout: 30_000});
  }
  expect(spawn.mock.calls.map(c => c[1])).toEqual([
    ["version"],["vm","list","-o","json"],["vm","services","status","qa-vm","-o","json"],
    ["sandbox","list","-o","json"],["sandbox","status","box","-o","json"],
    ["task","start","box","--task-id","case-1","--query","Check empty cart"],
  ]);
});
it("fails closed without exposing diagnostics or retrying", () => {
  for (const [index, patch] of [
    [0,"bad version"],[1,{kind:"local"}],[1,{linked_sandbox:"other"}],[2,{state:"stopped"}],
    [3,{sandbox_id:"other"}],[4,{agent_runtime:"codex"}],[4,{linked_vm:"other"}],[4,{image_verification_skipped:true}],
  ] as const) {
    const {spawn,replies} = mock();
    const item = replies[index] as any;
    if (!index) replies[0] = "private";
    else Object.assign(item.vms?.[0] ?? item.bindings?.[0] ?? item.sandbox ?? item,patch);
    expect(execute(approved)).toMatch(/^blocked-/);
    expect(spawn.mock.calls.length).toBeLessThan(6);
  }
  vi.mocked(spawnSync).mockImplementationOnce(() => { throw new Error("private"); });
  expect(execute(approved)).toBe("blocked-version");
  for (const receipt of ["private", "Started harness task case-1 in sandbox another", "Started harness task case-2 in sandbox box"]) {
    const {spawn,replies} = mock();
    replies[5] = receipt;
    expect(execute(approved)).toBe("submission-unknown");
    expect(spawn).toHaveBeenCalledTimes(6);
  }
});

it.skipIf(process.platform === "win32")("uses only a fake CLI and emits sanitized JSON", async () => {
  const {spawnSync} = await vi.importActual<typeof import("node:child_process")>("node:child_process");
  const dir = mkdtempSync(join(tmpdir(), "noca-"));
  const invoke = () => spawnSync(process.execPath, [
    "plugins/nereus/skills/noca/scripts/noca.mjs", ...approved,
  ], {encoding: "utf8", env: {PATH: dir}});
  try {
    const missing = invoke();
    expect(missing.status).toBe(1);
    expect(JSON.parse(missing.stdout).result).toBe("blocked-version");
    const cases = ["version", "vm list", "vm services", "sandbox list", "sandbox status", "task start"];
    const lines = mock().replies.map((reply, i) =>
      `  "${cases[i]}"*) echo '${typeof reply === "string" ? reply : JSON.stringify(reply)}' ;;`);
    writeFileSync(join(dir, "noca"), [
      "#!/bin/sh", "echo private >&2", 'case "$*" in', ...lines, "  *) exit 1 ;;", "esac", "",
    ].join("\n"), {mode: 0o700});
    const result = invoke();
    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(JSON.parse(result.stdout)).toEqual({result: "started-unverified", verified: false});
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});

it("rejects option-like, non-string, control and oversized queries before lookup", () => {
  const {spawn} = mock();
  for (const query of [" --approve-tools", "\u202eabc", "a\nb", "x".repeat(1001), 3, null])
    expect(execute([...approved.slice(0,3), query, ...approved.slice(4)])).toBe("blocked-input");
  expect(spawn).not.toHaveBeenCalled();
});
