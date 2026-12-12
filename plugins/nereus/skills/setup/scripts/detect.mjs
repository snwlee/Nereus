// 외부 도구 설치 상태 감지. 설치 명령은 플랫폼별 문자열이며 실행은 SKILL이 사용자 승인 후 한다.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { which } from "../../../hooks/scripts/lib/exec.mjs";
import { ENGINE_CANDIDATES } from "../../design/scripts/design-system.mjs";

const npm = (pkg) => ({ darwin: `npm install -g ${pkg}`, win32: `npm install -g ${pkg}`, linux: `npm install -g ${pkg}` });

export const TOOLS = [
  { bin: "node", label: "Node.js 22+", required: true, group: "기반", install: { darwin: "brew install node", win32: "winget install OpenJS.NodeJS.LTS", linux: "https://nodejs.org" } },
  { bin: "git", label: "Git", required: true, group: "기반", install: { darwin: "brew install git", win32: "winget install Git.Git", linux: "apt install git" } },
  { bin: "codegraph", label: "CodeGraph (코드 인덱스)", required: true, group: "코어", install: { darwin: "npm i -g @colbymchenry/codegraph && codegraph install", win32: "npm i -g @colbymchenry/codegraph; codegraph install", linux: "npm i -g @colbymchenry/codegraph" } },
  { bin: "ooo", label: "Ouroboros (인터뷰·평가)", required: true, group: "코어", install: { darwin: "brew tap q00/tap && brew install ouroboros-ai && ouroboros setup --runtime claude-cli", win32: "uv tool install --python 3.12 \"ouroboros-ai[mcp,tui]\"; ouroboros setup --runtime claude-cli", linux: "uv tool install --python 3.12 \"ouroboros-ai[mcp,tui]\" && ouroboros setup --runtime claude-cli" }, plugin: "/plugin marketplace add Q00/ouroboros && /plugin install ouroboros@ouroboros" },
  { bin: "ocr", label: "Open Code Review", required: true, group: "코어", install: npm("@alibaba-group/open-code-review") },
  { bin: "specify", label: "spec-kit (신규 프로젝트 스펙)", required: true, group: "코어", install: { darwin: "uv tool install specify-cli --from git+https://github.com/github/spec-kit.git", win32: "uv tool install specify-cli --from git+https://github.com/github/spec-kit.git", linux: "uv tool install specify-cli --from git+https://github.com/github/spec-kit.git" } },
  { bin: "openspec", label: "OpenSpec (기존 프로젝트 스펙)", required: true, group: "코어", install: npm("@fission-ai/openspec@latest") },
  { bin: "agent-browser", label: "agent-browser (브라우저 자동화 — e2e·스크린샷·콘솔)", required: true, group: "코어", install: npm("agent-browser"), note: "설치 후 `agent-browser install` 로 Chrome for Testing 을 받는다" },
  { bin: "typst", label: "Typst (PDF)", required: true, group: "코어", install: { darwin: "brew install typst", win32: "winget install Typst.Typst", linux: "cargo install typst-cli" } },
  { bin: "python3", label: "python3 (무료 이미지 생성 — Gemini 웹세션 · ui-ux-pro-max 데이터)", required: true, group: "코어", install: { darwin: "brew install python@3.12", win32: "winget install Python.Python.3.12", linux: "sudo apt-get install -y python3" }, note: "무료 이미지 생성에는 Gemini 웹 로그인 쿠키가 필요하다 — skills/image/scripts/cookies-import.mjs" },
  { bin: "codex", label: "Codex CLI (선택 2차 의견 — secondOpinion: \"codex\")", required: false, group: "선택", install: npm("@openai/codex"), plugin: "/plugin install codex@openai-codex" },
  { bin: "rtk", label: "rtk (토큰 절감)", required: false, group: "선택", install: { darwin: "brew install rtk", win32: "winget install rtk-ai.rtk", linux: "brew install rtk" } },
  { bin: "uv", label: "uv (Python 도구 설치용)", required: false, group: "선택", install: { darwin: "brew install uv", win32: "winget install astral-sh.uv", linux: "pipx install uv" } },
  { bin: "skillevaluator", label: "SkillEvaluator (스킬 품질 검사)", required: false, group: "선택", install: { darwin: "uv tool install git+https://github.com/NVIDIA/SkillEvaluator.git", win32: "uv tool install git+https://github.com/NVIDIA/SkillEvaluator.git", linux: "uv tool install git+https://github.com/NVIDIA/SkillEvaluator.git" } },
  { bin: "skillspector", label: "SkillSpector (스킬 보안 스캔)", required: false, group: "선택", install: { darwin: "uv tool install git+https://github.com/NVIDIA/skillspector.git", win32: "uv tool install git+https://github.com/NVIDIA/skillspector.git", linux: "uv tool install git+https://github.com/NVIDIA/skillspector.git" } },
  { bin: "strix", label: "Strix (앱 보안, Docker 필요)", required: false, group: "선택", install: { darwin: "uv tool install strix-agent", win32: "WSL2에서 uv tool install strix-agent", linux: "uv tool install strix-agent" } },
  { bin: "0security", label: "0security (저장소 전체 보안 스캔, 옵트인)", required: false, group: "선택", install: { darwin: "gh release download -R 0sec-labs/0security -p 0security-darwin-arm64 -p checksums.txt (확인·설치는 setup §3)", win32: "gh release download -R 0sec-labs/0security -p 0security-windows-x64.exe -p checksums.txt (확인·설치는 setup §3)", linux: "gh release download -R 0sec-labs/0security -p 0security-linux-x64 -p checksums.txt (확인·설치는 setup §3)" } },
  { bin: "xelatex", label: "XeLaTeX (PDF LaTeX 옵션)", required: false, group: "선택", install: { darwin: "brew install --cask basictex", win32: "winget install MiKTeX.MiKTeX", linux: "apt install texlive-xetex" } },
  { bin: "agent-reach", label: "Agent Reach (조사 — 플랫폼 원문 읽기)", required: false, group: "선택", install: { darwin: "uv tool install https://github.com/Panniantong/agent-reach/archive/main.zip", win32: "uv tool install https://github.com/Panniantong/agent-reach/archive/main.zip", linux: "uv tool install https://github.com/Panniantong/agent-reach/archive/main.zip" }, note: "**PyPI 의 `agent-reach` 는 동명이인이다**(jgalea/agent-reach, 채널 rss·youtube 둘뿐). 반드시 Panniantong 저장소에서 받는다. 설치 뒤 `agent-reach doctor` 로 살아 있는 채널을 본다. 기본은 읽기 전용 — `install --system` 은 기계를 바꾸므로 사용자 승인 뒤에만" },
  { bin: "notebooklm", label: "notebooklm-py (조사 전용 — 출처를 NotebookLM 노트북에 넣고 오디오 개요)", required: false, group: "선택", install: { darwin: "uv tool install \"notebooklm-py[browser]\"", win32: "uv tool install \"notebooklm-py[browser]\"", linux: "uv tool install \"notebooklm-py[browser]\"" }, note: "비공식 API(MIT) — 구글이 바꾸면 깨질 수 있다. 설치 후 `notebooklm login` 을 사용자가 한 번 한다(첫 실행이 Chromium ~170MB 를 받는다). 쿠키는 ~/.notebooklm/profiles/*/storage_state.json(0600)에 저장된다. 무료 한도: 노트북당 소스 50 · 채팅 50/일 · 오디오 개요 3/일. 없거나 로그인 전이면 research 가 이 단계를 건너뛴다" },
  { bin: "scrapling", label: "Scrapling (조사 전용 — 차단 사이트 본문 확보)", required: false, group: "선택", install: { darwin: "uv tool install \"scrapling[fetchers,ai]\"", win32: "uv tool install \"scrapling[fetchers,ai]\"", linux: "uv tool install \"scrapling[fetchers,ai]\"" }, note: "[fetchers] 만 깔면 Markdown 변환이 markdownify 없음으로 죽는다 — [fetchers,ai] 로 깐다. 브라우저는 `scrapling install` 이 성공이라 찍고 안 받는 일이 있다(2026-11-12 Windows) — 그러면 scrapling 도구 venv 의 python 으로 `python -m patchright install chromium`. 우리 앱의 E2E·design·SEO 에는 쓰지 않는다" },
  { bin: "anydoc", label: "anydoc (조사·인테이크 — 받은 Office·PDF 문서를 Markdown 으로)", required: false, group: "선택", install: npm("@firecrawl/anydoc"), note: "MIT, Rust 프리빌트 바이너리라 Python·ML 모델이 필요 없다. 텍스트 PDF·doc/docx·ppt/pptx·xls/xlsx·odt·rtf·epub·csv 를 로컬에서 바꾼다. 스캔 PDF 는 `NeedsOcr` 로 실패한다 — `--ocr hosted` 는 문서 **전체**를 Firecrawl 로 보내고 `FIRECRAWL_API_KEY` 가 필요하므로 사용자 승인 뒤에만 쓴다" },
  { bin: "flutter", label: "Flutter SDK", required: false, group: "스택", install: { darwin: "brew install --cask flutter", win32: "winget install Google.Flutter", linux: "https://docs.flutter.dev/get-started/install" } },
  { bin: "java", label: "JDK 21", required: false, group: "스택", install: { darwin: "brew install openjdk@21", win32: "winget install EclipseAdoptium.Temurin.21.JDK", linux: "apt install openjdk-21-jdk" } },
];

// PATH 의 실행 파일이 아니라 디렉터리로 설치되는 도구. bin 탐색으로는 찾을 수 없다.
export const DIR_TOOLS = [
  {
    key: "ui-ux-pro-max",
    label: "ui-ux-pro-max (디자인 방향 생성기, 데이터 엔진으로만)",
    required: false,
    group: "선택",
    entry: path.join("scripts", "search.py"),
    dirs: ({ env, home, cwd }) => ENGINE_CANDIDATES({ env, home, cwd }),
    install:
      "mkdir -p ~/.local/share/nereus && cd ~/.local/share/nereus && git clone --depth 1 --filter=blob:none --sparse https://github.com/nextlevelbuilder/ui-ux-pro-max-skill.git ui-ux-pro-max && cd ui-ux-pro-max && git sparse-checkout set .claude/skills/ui-ux-pro-max",
    note: "스킬로 설치하지 않는다 — 상류 번들에 nereus:design 과 트리거가 겹치는 design 스킬이 함께 들어 있다",
  },
];

export function detectDirs({ env = process.env, home = os.homedir(), cwd = process.cwd(), exists } = {}) {
  const has = exists ?? ((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
  return DIR_TOOLS.map((t) => ({
    bin: t.key,
    label: t.label,
    required: t.required,
    group: t.group,
    present: t.dirs({ env, home, cwd }).some((d) => has(path.join(d, t.entry))),
    installCmd: t.install,
    plugin: null,
    note: t.note ?? null,
  }));
}


export function detect({ platform = process.platform, probe = (bin) => !!which(bin) } = {}) {
  const key = platform === "win32" ? "win32" : platform === "darwin" ? "darwin" : "linux";
  return TOOLS.map((t) => ({ bin: t.bin, label: t.label, required: t.required, group: t.group, present: probe(t.bin), installCmd: t.install[key], plugin: t.plugin ?? null }));
}

export function renderTable(rows) {
  const lines = ["| 도구 | 구분 | 상태 | 설치 명령 |", "|---|---|---|---|"];
  for (const r of rows) lines.push(`| ${r.bin} | ${r.required ? "필수" : r.group} | ${r.present ? "✅" : "❌"} | ${r.present ? "" : "`" + r.installCmd + "`"} |`);
  return lines.join("\n");
}

if (process.argv[1] && /detect\.mjs$/.test(process.argv[1])) {
  const rows = [...detect(), ...detectDirs()];
  process.stdout.write(renderTable(rows) + "\n\n");
  const missing = rows.filter((r) => !r.present);
  process.stdout.write(missing.length ? `미설치 ${missing.length}개: ${missing.map((m) => m.bin).join(", ")}\n` : "모든 도구 설치됨\n");
  if (process.argv.includes("--json")) process.stdout.write(JSON.stringify(rows) + "\n");
}
