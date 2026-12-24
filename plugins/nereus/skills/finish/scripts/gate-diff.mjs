// gate.mjs 가 검사할 diff 를 모은다. 검사하지 못한 파일은 조용히 버리지 않고 unscanned 에 남긴다.
import { run } from "../../../hooks/scripts/lib/exec.mjs";
import { DOC_EXT } from "../../../hooks/scripts/lib/integrity.mjs";
import fs from "node:fs";
import path from "node:path";

// 미추적 파일의 본문 검사를 건너뛰려면 확장자와 NUL 을 **둘 다** 만족해야 한다. 하나만 보면 NUL 하나 넣은
// 소스나 이름만 바꾼 텍스트가 검사를 피한다. 텍스트 형식(svg 등)은 여기 넣지 않는다.
const BINARY_EXT = /\.(png|jpe?g|gif|webp|bmp|ico|tiff?|heic|avif|psd|pdf|zip|gz|tgz|7z|rar|jar|apk|aab|class|so|dll|dylib|exe|wasm|mp3|wav|ogg|flac|m4a|aac|mp4|mov|webm|avi|mkv|ttf|otf|woff2?|sqlite|glb|blend|fbx)$/i;
// 추적 파일은 git 이 바이너리로 보면 전부 안 읽었으므로, 확실한 바이너리 형식을 더 넓게 둔다.
// 이 목록을 미추적 검사에 쓰면 지금 검사하던 파일이 빠진다.
const TRACKED_BINARY_EXT = /\.(icns|docx|xlsx|pptx|bz2|xz|zst|aar|ipa|nupkg|pyc|o|a|obj|lib|pdb|node|ttc|eot|db|jks|keystore|p12|pfx|npy|npz|parquet|onnx|tflite|pt|pth|safetensors)$/i;
const SNIFF_BYTES = 8000; // git 의 바이너리 판별 범위와 같다
const BINARY_HEADER_MAX_BYTES = 200000; // 이보다 큰 바이너리는 헤더도 내지 않는다 (tests/ 아래 큰 에셋이 "테스트 변경"으로 치이지 않게)
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 미추적 텍스트 파일 하나의 검사 상한
const MAX_TOTAL_BYTES = 50 * 1024 * 1024; // 미추적 텍스트 전체의 검사 상한
const MAX_GIT_BYTES = 256 * 1024 * 1024; // git 출력 버퍼. spawnSync 기본값 1MB 는 diff 를 잘라 버린다

const DIFF_FLAGS = ["--no-color", "--no-ext-diff", "--no-textconv", "--src-prefix=a/", "--dst-prefix=b/"];

const unscannedFinding = (file, why) => ({ category: "unscanned", file, message: `${why} — 본문을 검사하지 못했다 (나누거나, 확인한 뒤 gate.exclude 에 선언)` });

// quotepath 를 꺼야 비ASCII 경로가 "\355..." 로 인용되지 않는다. 따옴표·역슬래시·제어문자는 그래도 인용된다.
const git = (cwd, args, maxBuffer = MAX_GIT_BYTES) => run("git", ["-c", "core.quotepath=false", ...args], { cwd, maxBuffer });
const QUOTED_NAME = /["\\\x00-\x1f\x7f]/;

// git 경로는 저장소 루트 기준이다. 하위 디렉터리에서 돌려도 같은 범위를 보려면 루트에서 읽는다.
export function repoRoot(cwd) {
  const r = git(cwd, ["rev-parse", "--show-toplevel"]);
  return r.ok ? r.stdout.replace(/\r?\n$/, "") : cwd;
}

// 실패(빈 출력)를 "변경 없음"으로 읽으면 검사 없이 통과하므로 unscanned 에 남긴다.
function output(cwd, args, label, unscanned, maxBuffer) {
  const r = git(cwd, args, maxBuffer);
  if (r.ok) return r.stdout;
  unscanned.push(unscannedFinding(label, `git 실패(${r.error ?? `exit ${r.status}`})`));
  return "";
}

export function listFiles(cwd, args = [], unscanned = []) {
  return output(cwd, ["ls-files", "-z", ...args], `git ls-files ${args.join(" ")}`.trim(), unscanned).split("\0").filter(Boolean);
}

// `--numstat -z` 출력. rename 은 "추가\t삭제\t\0이전\0새이름" 이다.
function parseNumstat(text) {
  const tokens = text.split("\0");
  const entries = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    const [added, , ...rest] = tokens[i].split("\t");
    const name = rest.join("\t");
    const paths = name ? [name] : [tokens[++i], tokens[++i]];
    entries.push({ binary: added === "-", file: paths.at(-1), paths });
  }
  return entries;
}

// git 이 바이너리로 본(NUL 이 든) 파일 중 알려진 바이너리 확장자가 아닌 것은 --text 로 본문을 다시 받는다.
export function trackedDiff(cwd, ranges, unscanned = []) {
  const parts = [];
  const unborn = !git(cwd, ["rev-parse", "--verify", "-q", "HEAD"]).ok;
  for (const range of ranges) {
    if (unborn && range[0] === "HEAD") continue; // 커밋이 없으면 --cached 가 staged 를 전부 본다
    const label = `git diff ${range.join(" ")}`;
    parts.push(output(cwd, ["diff", ...DIFF_FLAGS, ...range], label, unscanned));
    for (const { binary, file, paths } of parseNumstat(output(cwd, ["diff", "--numstat", "-z", ...range], label, unscanned))) {
      if (QUOTED_NAME.test(file)) unscanned.push(unscannedFinding(file, "git 이 diff 헤더에서 이름을 인용함"));
      if (!binary || BINARY_EXT.test(file) || TRACKED_BINARY_EXT.test(file)) continue;
      // rename 은 두 경로를 함께 줘야 바뀐 줄만 나온다.
      parts.push(output(cwd, ["--literal-pathspecs", "diff", ...DIFF_FLAGS, "--text", ...range, "--", ...paths], file, unscanned, MAX_FILE_BYTES * 2));
    }
  }
  return parts.join("\n");
}

function readHead(file) {
  const fd = fs.openSync(file, "r");
  try {
    const buf = Buffer.alloc(SNIFF_BYTES);
    return buf.subarray(0, fs.readSync(fd, buf, 0, SNIFF_BYTES, 0));
  } finally {
    fs.closeSync(fd);
  }
}

const diskReader = { size: (p) => fs.statSync(p).size, head: readHead, body: (p) => fs.readFileSync(p) };

const memoryReader = (readFile) => {
  const cache = new Map();
  const body = (p) => cache.get(p) ?? cache.set(p, Buffer.from(readFile(p))).get(p);
  return { size: (p) => body(p).length, head: (p) => body(p).subarray(0, SNIFF_BYTES), body };
};

// 미추적 파일은 git diff 에 안 나오므로 전체를 추가 라인으로 간주한 가짜 diff 를 만든다.
export function untrackedAsDiff(cwd, files, readFile = null, unscanned = []) {
  const reader = readFile ? memoryReader(readFile) : diskReader;
  let budget = MAX_TOTAL_BYTES;
  return files.map((f) => {
    const full = path.join(cwd, f);
    const block = (lines) => [`diff --git a/${f} b/${f}`, `+++ b/${f}`, ...lines].join("\n");
    let size, buf;
    try {
      size = reader.size(full);
      // 문서는 검사 대상이 아니므로 상한을 넘어도 막지 않고, 검사 예산도 쓰지 않는다.
      if (DOC_EXT.test(f) && size > MAX_FILE_BYTES) return "";
      if (BINARY_EXT.test(f) && reader.head(full).includes(0))
        return size > BINARY_HEADER_MAX_BYTES ? "" : block([`Binary files /dev/null and b/${f} differ`]);
      if (size > MAX_FILE_BYTES || size > budget) {
        unscanned.push(unscannedFinding(f, size > MAX_FILE_BYTES ? "파일이 10MB 를 넘음" : "미추적 파일 합계가 50MB 를 넘음"));
        return "";
      }
      buf = reader.body(full);
    } catch (e) {
      // ENOENT: 목록을 뽑은 뒤 사라짐. EISDIR: 파일이 아닌 항목(중첩 저장소 디렉터리).
      if (e.code !== "ENOENT" && e.code !== "EISDIR") unscanned.push(unscannedFinding(f, `읽기 실패(${e.code ?? e.message})`));
      return "";
    }
    if (!DOC_EXT.test(f)) budget -= size;
    return block(buf.toString("utf8").split("\n").map((l) => "+" + l));
  }).filter(Boolean).join("\n");
}
