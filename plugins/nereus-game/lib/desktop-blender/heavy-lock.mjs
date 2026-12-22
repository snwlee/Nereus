// heavy-lock - 데스크탑 무거운 작업의 예약(D:\Orca-Desktop-Work\_out\heavy-lock: 디렉터리 + owner.txt).
//
// 획득: owner.txt 를 담은 임시 디렉터리를 잠금 이름으로 rename 한다. 이미 있으면 실패하므로 확인과 잡기 사이에 틈이 없고,
//       주인 없는 잠금이 잠깐이라도 생기지 않는다. 다른 작업의 mkdir 방식과도 서로 배타적이다.
// 해제: 분리된 감시 프로세스(`desktop-blender.mjs reap`)가 맡는다. 래퍼가 어떻게 죽어도 stdin 이 닫히므로 SIGKILL 에도 돈다.
//       자기 owner 줄이 그대로이고 자기 Blender 가 끝난 잠금만 지운다. 남의 잠금·주인 모를 잠금은 건드리지 않는다.
// 주의: 맥의 ssh 가 죽어도 데스크탑의 powershell 은 계속 돌아 Blender 를 뒤늦게 띄울 수 있다(실측 2026-12-22).
//       그래서 기동을 시도했는데 PID 를 모르면 잠시 기다린 뒤, 잠금 시작 이후에 뜬 Blender 가 있는 동안 잠금을 둔다.
//       남의 Blender 일 수도 있으므로 어떤 프로세스도 종료하지 않는다(해제가 늦어질 뿐이다).
import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import os from "node:os";
import { fileURLToPath } from "node:url";

const REAPER_SCRIPT = fileURLToPath(new URL("./desktop-blender.mjs", import.meta.url));
const TASK_ID = /^task_[A-Za-z0-9]{8,}$/;
const DEFAULT_LATE_START_MS = 60_000; // 끊긴 기동이 Blender 를 띄울 수 있는 시간
const DEFAULT_GONE_MS = 20_000; // 내린 Blender 가 사라지기를 기다리는 시간
const GONE_POLL_MS = 500;
export const lateStartMs = (env = process.env) => Number(env.DESKTOP_BLENDER_LATE_START_MS) || DEFAULT_LATE_START_MS;
const RELEASE_WAIT_MS = 20_000;
// 감시 프로세스의 종료 코드별 안내
const RELEASE_REPORT = {
  0: "이 세션이 만든 잠금을 지웠다.",
  1: "잠금 해제를 아직 확인하지 못했다. 감시 프로세스가 계속 시도한다.",
  2: "잠금의 주인이 바뀌어 지우지 않았다.",
};
const OFFLINE = "데스크탑에 연결할 수 없다(꺼져 있음). 3D 단계를 건너뛰고 태스크로 남긴다.";

/** 이벤트 루프를 막지 않는 ssh 한 번. 기동 중에도 ping·tools/list 에 답해야 한다. */
export function sshRun(host, command, timeout) {
  return new Promise((resolve) => {
    execFile("ssh", ["-n", "-o", "ConnectTimeout=6", "-o", "BatchMode=yes", host, command], { encoding: "utf8", timeout }, (error, stdout) =>
      resolve({ ok: !error, stdout: stdout ?? "" }),
    );
  });
}

export const psQuote = (value) => `'${String(value).replace(/'/g, "''")}'`;

const lines = (text) => text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 원격 명령은 Windows 의 기본 셸(PowerShell 5.1)이 받는다. 큰따옴표는 전달 중에 깨질 수 있어 쓰지 않는다.
function acquireScript(lockDir, owner) {
  const tmp = `${lockDir}.tmp-${randomBytes(4).toString("hex")}`;
  return [
    `$o=${psQuote(owner)}; $l=${psQuote(lockDir)}; $t=${psQuote(tmp)}`,
    "New-Item -ItemType Directory -Path $t | Out-Null",
    "Set-Content -LiteralPath ($t+'\\owner.txt') -Value @($o, ('start '+(Get-Date -Format s))) -Encoding ASCII",
    "try { [System.IO.Directory]::Move($t,$l); 'ACQUIRED' } catch { Remove-Item -LiteralPath $t -Recurse -Force; if (Test-Path -LiteralPath $l) { 'LOCKED'; Get-Content -LiteralPath ($l+'\\owner.txt') -ErrorAction SilentlyContinue } else { 'FAILED' } }",
  ].join("; ");
}

// PID 를 모를 때(lateCheck)는 owner.txt 의 시작 시각 이후에 뜬 Blender 가 있으면 BUSY. 읽을 수 없는 남의 프로세스는 우리 것이 아니다.
function releaseScript(lockDir, owner, pid, lateCheck) {
  const late =
    "elseif ($late -and ($s=Get-Content -LiteralPath ($l+'\\owner.txt') -ErrorAction SilentlyContinue | Select-Object -Skip 1 -First 1) -and (Get-Process -Name blender -ErrorAction SilentlyContinue | Where-Object { try { $_.StartTime -ge [datetime]$s.Substring(6) } catch { $false } })) { 'BUSY' }";
  return [
    `$o=${psQuote(owner)}; $l=${psQuote(lockDir)}; $p=${Number(pid) || 0}; $late=$${lateCheck ? "true" : "false"}`,
    "if (-not (Test-Path -LiteralPath $l)) { 'NONE' } elseif ((Get-Content -LiteralPath ($l+'\\owner.txt') -TotalCount 1 -ErrorAction SilentlyContinue) -cne $o) { 'NOTMINE' } elseif ($p -and (Get-Process -Id $p -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq 'blender' })) { 'BUSY' } " + late + " else { Remove-Item -LiteralPath $l -Recurse -Force; 'RELEASED' }",
  ].join("; ");
}

/** 원격 Blender PID 가 사라졌는지 확인한다. 확인하지 못하면(접속 실패 포함) false. */
export async function waitGone({ host }, pid, env = process.env) {
  const polls = Math.ceil((Number(env.DESKTOP_BLENDER_GONE_MS) || DEFAULT_GONE_MS) / GONE_POLL_MS);
  const script = [
    `$p=${Number(pid) || 0}; $n=${polls}; $r='ALIVE'`,
    `for ($i=0; $i -le $n; $i++) { if (-not (Get-Process -Id $p -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq 'blender' })) { $r='GONE'; break }; Start-Sleep -Milliseconds ${GONE_POLL_MS} }`,
    "$r",
  ].join("; ");
  const r = await sshRun(host, script, polls * GONE_POLL_MS + 10_000);
  return lines(r.stdout)[0] === "GONE";
}

function newOwner() {
  const host = os.hostname().replace(/[^A-Za-z0-9.-]/g, "") || "mac";
  return `blender-mcp ${host}:${process.pid}:${randomBytes(4).toString("hex")} desktop-blender`;
}

// 거절 안내를 그대로 베껴 desktop_lock 에 넣지 못하게 task ID 를 줄인다. 누구인지는 알아볼 수 있다.
const maskTaskIds = (text) => text.replace(/task_[A-Za-z0-9]+/g, (id) => (id.length > 9 ? `${id.slice(0, 9)}…` : id));

function lockedMessage(holder) {
  return [
    `데스크탑 heavy-lock 을 다른 작업이 잡고 있어 Blender 를 띄우지 않는다(주인: ${maskTaskIds(holder.join(" / ")).slice(0, 200) || "알 수 없음"}).`,
    "이 잠금을 네 작업이 직접 잡았다면 desktop_lock 도구에 네 작업 ID(Dispatch 프롬프트의 Task ID)를 넘긴 뒤 다시 호출한다.",
    "이 안내나 owner.txt 에서 읽은 ID 를 넣지 않는다. 네 잠금이 아니면 풀린 뒤 다시 호출한다.",
  ].join(" ");
}

function startReaper(owner) {
  const child = spawn(process.execPath, [REAPER_SCRIPT, "reap", owner], { detached: true, stdio: ["pipe", "ignore", "ignore"] });
  const exited = new Promise((resolve) => {
    child.on("error", () => resolve(1));
    child.on("exit", (code) => resolve(code ?? 1));
  });
  child.stdin.on("error", () => {});
  child.unref();
  return {
    tell: (line) => child.stdin.writable && child.stdin.write(`${line}\n`),
    finish: () => {
      child.stdin.end();
      return exited;
    },
  };
}

const settleWithin = (promise, ms, fallback) =>
  Promise.race([promise, new Promise((resolve) => setTimeout(resolve, ms, fallback).unref())]);

/** 이 MCP 프로세스(= 세션 하나)의 잠금 상태. 선언한 task ID 는 여기 메모리에만 있어 다른 세션에 새지 않는다. */
export function createLockKeeper(cfg) {
  let claimed = "";
  let releasing = Promise.resolve(0);

  return {
    claim(taskId) {
      if (!TASK_ID.test(taskId ?? "")) return false;
      claimed = taskId;
      return true;
    },
    unclaim() {
      claimed = "";
    },
    /** 잠금을 잡거나 선언한 작업의 잠금을 빌린다. 둘 다 아니면 보일 메시지로 throw. */
    async acquire() {
      if ((await settleWithin(releasing, RELEASE_WAIT_MS, "pending")) === "pending") {
        throw new Error("이전 기동의 heavy-lock 해제를 확인하는 중이다. 1~2분 뒤 다시 호출한다.");
      }
      const owner = newOwner();
      const reaper = startReaper(owner); // 획득보다 먼저 띄운다. 획득 직후에 죽어도 풀 주체가 있다
      const r = await sshRun(cfg.host, acquireScript(cfg.lockDir, owner), 15_000);
      const [state, ...holder] = lines(r.stdout);
      // 상태 줄이 있으면 믿는다. PowerShell 은 조용히 넘긴 오류(owner.txt 없음 등)에도 종료 코드 1 을 낼 수 있다.
      if (state === "ACQUIRED") {
        reaper.tell("held");
        let done;
        return {
          launching: () => reaper.tell("launch"),
          notLaunched: () => reaper.tell("nolaunch"), // 원격 스크립트가 실패를 알렸다. 뒤늦게 뜰 것이 없다
          tunnel: (pid) => reaper.tell(`ssh ${pid}`),
          blender: (pid) => reaper.tell(`blender ${pid}`),
          release() {
            done ??= releasing = reaper.finish();
            return settleWithin(done, RELEASE_WAIT_MS, 1).then((code) => RELEASE_REPORT[code] ?? RELEASE_REPORT[1]);
          },
        };
      }
      if (state === "LOCKED") {
        reaper.tell("cancel");
        reaper.finish();
        if (!claimed || !holder[0]?.match(/task_[A-Za-z0-9]+/g)?.includes(claimed)) throw new Error(lockedMessage(holder));
        return { launching() {}, notLaunched() {}, tunnel() {}, blender() {}, release: async () => "빌린 잠금은 그대로 뒀다." };
      }
      reaper.finish(); // 응답이 없었어도 원격에서는 만들어졌을 수 있다
      throw new Error(r.ok ? "heavy-lock 을 만들지 못했다(데스크탑의 _out 폴더를 확인한다)." : OFFLINE);
    },
  };
}

/** 고아가 된 우리 터널만 끊는다. pid 가 재사용됐을 수 있어 명령줄을 확인한다. */
function killTunnel(pid) {
  return new Promise((resolve) => {
    execFile("ps", ["-o", "command=", "-p", String(pid)], { encoding: "utf8" }, (error, stdout) => {
      if (!error && stdout.includes("blender-hold")) {
        try {
          process.kill(pid);
        } catch {
          // 그 사이 끝났다
        }
      }
      resolve();
    });
  });
}

/** 감시 프로세스 본체. stdin 이 닫힐 때까지(= 래퍼가 끝나거나 세션을 내릴 때까지) 기다린 뒤 잠금을 푼다. */
export async function runReaper({ host, lockDir }, owner, env = process.env) {
  const retryMs = Number(env.DESKTOP_BLENDER_REAP_RETRY_MS) || 5000;
  const settleMs = Number(env.DESKTOP_BLENDER_REAP_SETTLE_MS) || 20_000;
  const told = new Map();
  let buf = "";
  for await (const chunk of process.stdin.setEncoding("utf8")) buf += chunk;
  for (const line of lines(buf)) {
    const [key, value = ""] = line.split(" ");
    told.set(key, value);
  }
  if (told.has("cancel")) return 0;
  if (told.has("ssh")) await killTunnel(Number(told.get("ssh")));
  const unknownPid = told.has("launch") && !told.has("nolaunch") && !told.has("blender");
  if (unknownPid) await sleep(lateStartMs(env)); // 늦게 뜰 시간을 준 뒤에 본다

  let settled = told.has("held");
  const attempts = settled ? 120 : 6; // 잡은 잠금은 기본 간격으로 약 10분, 획득이 확인되지 않았으면 30초만 본다
  for (let i = 0; i < attempts; i += 1) {
    const r = await sshRun(host, releaseScript(lockDir, owner, told.get("blender"), unknownPid), 15_000);
    const state = lines(r.stdout)[0];
    if (state === "RELEASED") return 0;
    if (state === "NOTMINE") return 2;
    if (state === "NONE") {
      if (settled) return 0;
      settled = true; // 획득 요청이 아직 가는 중일 수 있다. 한 번 더 본다
      await sleep(settleMs);
    } else {
      await sleep(retryMs);
    }
  }
  return 1;
}
