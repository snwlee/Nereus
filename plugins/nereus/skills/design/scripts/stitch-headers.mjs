#!/usr/bin/env node
// Stitch MCP 인증 헤더 도우미 — 키 값은 CredStore 파일 항목에서만 읽는다.
//   node stitch-headers.mjs status   → 키 유무만 출력(값은 출력하지 않는다). 있음 0 / 없음 3
//   node stitch-headers.mjs headers  → MCP 클라이언트(headersHelper)가 읽는 JSON 한 줄. 없으면 3
// 키 파일 경로는 환경변수 STITCH_API_KEY_FILE (CredStore 항목 design.stitch-api-key 의 env 이름).
import { readFileSync, statSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const KEY_FILE_ENV = "STITCH_API_KEY_FILE";
const HEADER_NAME = "X-Goog-Api-Key";
const MISSING_GUIDE =
  "Stitch API 키가 없다 — Stitch 경로를 건너뛴다. 오너가 Stitch 앱(설정의 API key)에서 키를 만들어 " +
  "CredStore 항목 design.stitch-api-key(파일, env STITCH_API_KEY_FILE)에 넣어야 한다.";

/** 키를 읽는다. 없거나 비어 있거나 그룹/기타 권한이 열려 있으면 null 과 사유를 돌려준다. */
function readStitchKey(env = process.env) {
  const file = env[KEY_FILE_ENV];
  if (!file) return { key: null, reason: `${KEY_FILE_ENV} 미설정` };
  try {
    // Windows 는 POSIX 권한 비트가 없어 검사하지 않는다(ACL 은 OS 가 정한다).
    const mode = process.platform === "win32" ? 0 : statSync(file).mode & 0o077;
    if (mode !== 0) return { key: null, reason: "키 파일 권한이 열려 있음(chmod 600 필요)" };
    const key = readFileSync(file, "utf8").trim();
    return key ? { key, reason: null } : { key: null, reason: "키 파일이 비어 있음" };
  } catch {
    return { key: null, reason: "키 파일을 읽을 수 없음" };
  }
}

function run(argv, env = process.env, out = process.stdout, err = process.stderr) {
  const mode = argv[0] ?? "headers";
  const { key, reason } = readStitchKey(env);
  if (mode !== "status" && mode !== "headers") {
    err.write("usage: stitch-headers.mjs status|headers\n");
    return 2;
  }
  if (!key) {
    err.write(`${MISSING_GUIDE} (${reason})\n`);
    if (mode === "status") out.write("stitch: key-missing\n");
    return 3;
  }
  out.write(mode === "status" ? "stitch: key-present\n" : JSON.stringify({ [HEADER_NAME]: key }) + "\n");
  return 0;
}

const isMain = () => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (isMain()) process.exitCode = run(process.argv.slice(2));
