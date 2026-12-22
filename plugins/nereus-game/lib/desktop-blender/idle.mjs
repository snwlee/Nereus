// idle - 유휴 자동 반납의 조건. 세션이 며칠 열려 있어도 heavy-lock 이 데스크탑 대기열을 막지 않게 한다.
//
// 내리기 전에 (1) 백그라운드 렌더 작업이 없는지 확인하고 (2) 장면의 복구 사본을 저장한다. 하나라도 실패하면 throw 해
// 내리지 않는다. blocking 렌더·베이크는 처리 중인 호출이라 애초에 유휴가 아니다. save_copy 는 작업 파일을 건드리지 않는다.
import { randomBytes } from "node:crypto";

const DEFAULT_IDLE_MINUTES = 15;
const DEFAULT_RECOVERY_DIR = "D:\\GameDev\\blender-mcp\\_out\\recovery";

const textOf = (result) => (result.content ?? []).map((c) => c.text ?? "").join(" ").slice(0, 300);

function recoveryName(now = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  return `idle-${stamp}-${randomBytes(4).toString("hex")}.blend`;
}

export function idlePolicy(env = process.env) {
  const asked = Number(env.DESKTOP_BLENDER_IDLE_MINUTES);
  const minutes = asked > 0 && Number.isFinite(asked) ? asked : DEFAULT_IDLE_MINUTES;
  const dir = env.DESKTOP_BLENDER_RECOVERY || DEFAULT_RECOVERY_DIR;

  return {
    ms: minutes * 60_000,
    /** @param callTool (name, args) => Promise<MCP tool result>. 내려도 되면 안내문을 돌려준다 */
    async prepare(callTool) {
      const status = await callTool("render", { action: "status" });
      const jobs = status.structuredContent?.jobs;
      if (status.isError || !Array.isArray(jobs)) throw new Error(`렌더 작업 상태를 확인하지 못했다: ${textOf(status)}`);
      if (jobs.some((job) => job.state === "running")) throw new Error("렌더 작업이 돌고 있다");

      const path = `${dir}\\${recoveryName()}`;
      const saved = await callTool("file", { action: "save_copy", path, atomic: true, compress: true, no_thumbnail: true, verify: true });
      if (saved.isError) throw new Error(`복구 사본 저장에 실패했다: ${textOf(saved)}`);
      return `유휴 ${minutes}분이 지나 Blender 를 내렸었다(지금은 새로 띄운 장면). 내리기 전 장면의 복구 사본: ${path} — file action=open 으로 연다. 원본 파일은 덮어쓰지 않았다.`;
    },
  };
}
