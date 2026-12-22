#!/usr/bin/env node
// 대상 하나의 페이지 종류를 분류하고, 랜딩일 때만 taste-skill 을 빌더로 고른다.
// 규칙의 정본: openspec design-builders 스펙.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { readInventory } from "../../../hooks/scripts/lib/plugin-inventory.mjs";
import { claudeDir } from "../../../hooks/scripts/lib/paths.mjs";
import { which as whichFn } from "../../../hooks/scripts/lib/exec.mjs";

export const SIGNALS = Object.freeze({
  landing: Object.freeze({
    brief: Object.freeze(["랜딩", "마케팅 페이지", "마케팅 사이트", "회사 소개", "홈페이지", "웹사이트", "프로모션 페이지", "제품 소개 페이지", "브랜드 사이트", "포트폴리오 사이트", "landing", "landing page", "marketing page", "marketing site", "homepage", "website", "company site"]),
    files: Object.freeze(["landing", "(landing)", "(marketing)"]),
  }),
  app: Object.freeze({
    brief: Object.freeze(["대시보드", "관리자", "관리 화면", "관리 페이지", "어드민", "백오피스", "편집기", "앱 화면", "설정 화면", "dashboard", "admin", "back office", "backoffice", "settings page"]),
    files: Object.freeze(["admin", "dashboard", "settings", "(admin)", "(dashboard)", "(app)"]),
  }),
});

const TASTE_ID = "taste-skill@taste-skill";
const TASTE_MARKETPLACE = "Leonxlnx/taste-skill";
const TASTE_SKILL = "taste-skill:design-taste-frontend";
const TASTE_AUDITED_VERSION = "2.5.1";
export const TASTE_INSTALL = Object.freeze([
  `nereus:skill-audit 로 ${TASTE_MARKETPLACE} 점검`,
  `claude plugin marketplace add ${TASTE_MARKETPLACE}`,
  `claude plugin install ${TASTE_ID} --scope project`,
]);
export const TASTE_ENABLE = Object.freeze([`claude plugin enable ${TASTE_ID} --scope project`]);

const HANGUL = /[가-힣]/;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function briefHits(brief, signals) {
  const text = brief.toLowerCase();
  return signals.filter((s) =>
    HANGUL.test(s) ? text.includes(s) : new RegExp("\\b" + escapeRe(s) + "s?\\b").test(text),
  );
}

function fileHits(files, signals) {
  const hits = [];
  for (const f of files) {
    const segs = f.split(/[\\/]/).map((s) => s.toLowerCase());
    const last = segs[segs.length - 1] ?? "";
    const candidates = [...segs, last.replace(/\.[^.]+$/, "")];
    for (const s of signals) if (candidates.includes(s)) hits.push("file:" + s);
  }
  return hits;
}

export function pageKind({ brief = "", files = [] } = {}) {
  const fileList = files ?? [];
  const landing = [...briefHits(brief ?? "", SIGNALS.landing.brief), ...fileHits(fileList, SIGNALS.landing.files)];
  const app = [...briefHits(brief ?? "", SIGNALS.app.brief), ...fileHits(fileList, SIGNALS.app.files)];
  const signals = [...new Set([...landing, ...app])];
  const kind = app.length > 0 ? "app" : landing.length > 0 ? "landing" : "unknown";
  return { kind, signals };
}

export function tasteState(inventory, enabledMaps = []) {
  const entry = (inventory ?? []).find((r) => r.name === TASTE_ID);
  if (!entry) return { installed: false, enabled: false, version: null };
  const enabled = (enabledMaps ?? []).reduce(
    (acc, map) => (map && Object.hasOwn(map, TASTE_ID) ? map[TASTE_ID] === true : acc),
    entry.enabled === true,
  );
  return { installed: true, enabled, version: entry.version ?? null };
}

export function readiness({ nodeVersion, chromePath }) {
  const notReady = [];
  const m = /^v?(\d+)/.exec(String(nodeVersion ?? ""));
  if (!m || Number(m[1]) < 22) notReady.push("node<22");
  if (!chromePath) notReady.push("no-chrome");
  return { ok: notReady.length === 0, notReady };
}

export function builderFor(kind, { taste, ready }) {
  if (kind !== "landing") return { builder: "default" };
  const extra = ready.ok ? {} : { notReady: ready.notReady };
  if (!taste.installed) return { builder: "default", install: TASTE_INSTALL, ...extra };
  if (!taste.enabled) return { builder: "default", enable: TASTE_ENABLE, ...extra };
  if (!ready.ok) return { builder: "default", notReady: ready.notReady };
  return { builder: "taste-skill", skill: TASTE_SKILL };
}

export function versionNote(taste) {
  if (!taste.installed || taste.version === TASTE_AUDITED_VERSION) return null;
  if (taste.version === null || taste.version === undefined) return "taste-skill 버전을 알 수 없다 — skill-audit 로 다시 점검";
  return `taste-skill ${taste.version} 은 Nereus 가 기준으로 삼은 ${TASTE_AUDITED_VERSION} 과 다르다 — skill-audit 로 다시 점검`;
}

const UNIX_BROWSERS = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "msedge"];
const DARWIN_BROWSERS = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
];

export function findChrome({ env = process.env, which = whichFn, exists = fs.existsSync, platform = process.platform } = {}) {
  if (env.CHROME_PATH && exists(env.CHROME_PATH)) return env.CHROME_PATH;
  for (const name of UNIX_BROWSERS) {
    const found = which(name);
    if (found) return found;
  }
  return platformBrowsers(platform, env).find((p) => exists(p)) ?? null;
}

function platformBrowsers(platform, env) {
  if (platform === "darwin") return DARWIN_BROWSERS;
  if (platform !== "win32") return [];
  return [
    path.win32.join(env.ProgramFiles ?? "C:\\Program Files", "Google", "Chrome", "Application", "chrome.exe"),
    path.win32.join(env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)", "Microsoft", "Edge", "Application", "msedge.exe"),
  ];
}

function readEnabled(file) {
  try {
    const map = JSON.parse(fs.readFileSync(file, "utf8"))?.enabledPlugins;
    return map && typeof map === "object" && !Array.isArray(map) ? map : {};
  } catch {
    return {};
  }
}

// 설치기록의 한 항목은 { scope, projectPath, version } 다. user·managed(또는 범위 없음)는 어디서나,
// project·local 은 projectPath 또는 그 하위 폴더에서만 적용된다(Claude Code 2.1.335 의 적용 판정과 같은 기준).
function appliesHere(record, cwd) {
  if (!record || typeof record !== "object") return false;
  if (!record.scope || record.scope === "user" || record.scope === "managed") return true;
  if (typeof record.projectPath !== "string") return false;
  const rel = path.relative(path.resolve(record.projectPath), path.resolve(cwd));
  return !rel.startsWith("..") && !path.isAbsolute(rel);
}

// readInventory 는 첫 설치기록만 본다. taste-skill 은 이 cwd 에 적용되는 기록으로 바꾸고, 없으면 미설치로 뺀다.
function scopedInventory(inventory, pluginsFile, cwd) {
  const entry = inventory.find((r) => r.name === TASTE_ID);
  if (!entry) return inventory;
  const rest = inventory.filter((r) => r.name !== TASTE_ID);
  let records;
  try {
    records = JSON.parse(fs.readFileSync(pluginsFile, "utf8"))?.plugins?.[TASTE_ID];
  } catch {
    return rest;
  }
  const list = Array.isArray(records) ? records : [records];
  const hit = list.find((r) => appliesHere(r, cwd));
  return hit ? [...rest, { ...entry, version: hit.version ?? null }] : rest;
}

function logLines(file) {
  try {
    return fs.readFileSync(file, "utf8").split("\n").flatMap((line) => {
      try {
        return line.trim() ? [JSON.parse(line)] : [];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

function appendLog(file, record, err) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify(record) + "\n");
  } catch (e) {
    err("builder-log 기록 실패: " + e.message + "\n");
  }
}

// 이 cwd 기준 taste-skill 설치·활성 상태와 실행 요건. 빌더 선택과 --setup 진단이 함께 쓴다.
function inspect({ env, cwd, home, platform }) {
  const base = claudeDir({ env, home: env.CLAUDE_CONFIG_DIR ? undefined : home });
  const pluginsFile = path.join(base, "plugins", "installed_plugins.json");
  const inventory = scopedInventory(
    readInventory({ pluginsFile, settingsFile: path.join(base, "settings.json") }),
    pluginsFile,
    cwd,
  );
  const enabledMaps = [
    path.join(base, "settings.json"),
    path.join(cwd, ".claude", "settings.json"),
    path.join(cwd, ".claude", "settings.local.json"),
  ].map(readEnabled);
  const nodeVersion = Object.hasOwn(env, "NEREUS_NODE_VERSION") ? env.NEREUS_NODE_VERSION : process.version;
  const chromePath = Object.hasOwn(env, "NEREUS_CHROME_PATH") ? env.NEREUS_CHROME_PATH : findChrome({ env, platform });
  return {
    taste: tasteState(inventory, enabledMaps),
    ready: readiness({ nodeVersion, chromePath }),
    envOverrides: ENV_KEYS.filter((k) => Object.hasOwn(env, k)),
  };
}

// setup 이 보여 줄 진단: 다음에 실행할 명령(next)과 부족한 실행 요건. 기록은 남기지 않는다.
function setupReport({ taste, ready, envOverrides }) {
  let next = [];
  if (!taste.installed) next = TASTE_INSTALL;
  else if (!taste.enabled) next = TASTE_ENABLE;
  return compact({
    taste,
    next,
    notReady: ready.ok ? null : ready.notReady,
    versionNote: versionNote(taste),
    envOverrides,
  });
}

const isEmpty = (v) => v === undefined || v === null || (Array.isArray(v) && v.length === 0);
const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => !isEmpty(v)));
const ENV_KEYS = ["NEREUS_NODE_VERSION", "NEREUS_CHROME_PATH"];

export function main({ argv, env, cwd, home, platform, out, err }) {
  let values, positionals;
  try {
    ({ values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      strict: true,
      options: {
        files: { type: "string" },
        kind: { type: "string" },
        fallback: { type: "string" },
        setup: { type: "boolean" },
      },
    }));
  } catch (e) {
    err(e.message + "\n");
    return 2;
  }
  if (values.setup) {
    if (values.kind !== undefined || values.fallback !== undefined) {
      err("--setup 은 --kind·--fallback 과 함께 쓸 수 없다\n");
      return 2;
    }
    out(JSON.stringify(setupReport(inspect({ env, cwd, home, platform }))) + "\n");
    return 0;
  }
  if (values.kind !== undefined && values.kind !== "landing" && values.kind !== "app") {
    err("--kind 는 landing·app 만 받는다\n");
    return 2;
  }
  if (values.fallback === "") {
    err("--fallback 사유가 비어 있다\n");
    return 2;
  }

  const brief = positionals[0] ?? "";
  const files = (values.files ?? "").split(",").map((f) => f.trim()).filter(Boolean);
  const logFile = path.join(cwd, ".nereus", "design", "builder-log.jsonl");
  const base = { at: new Date().toISOString(), brief: brief.slice(0, 200), files };

  if (values.fallback !== undefined) {
    appendLog(logFile, { ...base, fallback: values.fallback }, err);
    return 0;
  }

  const classified = pageKind({ brief, files });
  const kind = values.kind ?? classified.kind;
  const signals = values.kind ? [...classified.signals, "kind-override"] : classified.signals;

  const { taste, ready, envOverrides } = inspect({ env, cwd, home, platform });
  const choice = builderFor(kind, { taste, ready });

  let install = choice.install;
  let installShown;
  if (install && logLines(logFile).some((r) => r && Object.hasOwn(r, "install"))) {
    install = undefined;
    installShown = true;
  }

  const result = compact({
    kind,
    signals,
    ...choice,
    install,
    versionNote: kind === "landing" ? versionNote(taste) : null,
    installShown,
    envOverrides,
  });
  out(JSON.stringify(result) + "\n");
  appendLog(logFile, { ...base, ...result }, err);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(
    main({
      argv: process.argv.slice(2),
      env: process.env,
      cwd: process.cwd(),
      home: os.homedir(),
      platform: process.platform,
      out: (s) => process.stdout.write(s),
      err: (s) => process.stderr.write(s),
    }),
  );
}
