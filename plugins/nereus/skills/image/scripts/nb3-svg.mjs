#!/usr/bin/env node
// Nano Banana 3 SVG 옵트인 CLI — `nereus:image` 의 **유료** 경로.
//
//   node nb3-svg.mjs estimate [--size 1K|2K|4K|8K] [--layers N]
//   node nb3-svg.mjs generate --prompt "..." --approve-usd <금액> [--size 1K] [--layers 4]
//                             [--file ref.png ...] [--out DIR] [--name NAME]
//
// 게이트: 생성 전에 예상 비용을 보여 주고, 사용자가 승인한 금액(--approve-usd)이 예상 비용 이상일 때만
// 호출한다. 승인 금액이 없거나 모자라면 요청을 보내지 않는다(종료코드 3).
// 키: GEMINI_API_KEY (또는 GEMINI_API_KEY_FILE). CredStore 의 creds_run 이 자식 프로세스 env 로만 주입한다.
//     값은 출력·로그·에러 어디에도 남기지 않는다. 키가 없으면 건너뛰고(종료코드 4) 안내한다.
// 출처(2026-12-09 확인): aistudio.google.com/docs/models/gemini-nano-banana-3 · /docs/pricing
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const MODEL = "gemini-nano-banana-3";
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
const API_REVISION = "2026-05-20";
const PRICING_CHECKED = "2026-12-09";

const EXIT = Object.freeze({ OK: 0, FAILED: 1, USAGE: 2, NOT_APPROVED: 3, NO_KEY: 4 });

// 표준(Standard) 요금, USD. 공식 문서 값이다 — 바뀌면 여기만 고친다.
const PRICE = Object.freeze({
  imageOutPerM: 30,
  textOutPerM: 7.5,
  inputPerM: 1.5,
  perImage: Object.freeze({ "1K": 0.0336, "2K": 0.0504, "4K": 0.113, "8K": 0.3402 }),
});
const SVG_TEXT_TOKEN_BUDGET = 16_000; // SVG 본문 출력 상한 가정(상한 추정용)
const INPUT_IMAGE_TOKENS = 1120;
const SAFETY_MULTIPLIER = 1.5; // thinking 토큰·레이어 과금 미공개분 여유. 그래도 보장은 아니다
const MAX_APPROVAL_RATIO = 2;    // 승인 금액이 예상의 2배를 넘으면 오입력으로 보고 막는다
const REQUEST_TIMEOUT_MS = 300_000; // 레이어 분해는 5분 이상 걸릴 수 있다(문서 권장)
const MIN_LAYERS = 3;
const MAX_LAYERS = 6;

const round4 = (x) => Math.round(x * 1e4) / 1e4;

function parseSize(size = "1K") {
  const s = String(size).toUpperCase();
  if (!(s in PRICE.perImage)) throw new Error(`지원하지 않는 크기: ${size} (1K·2K·4K·8K — 0.5K 는 이 모델에서 안 된다)`);
  return s;
}

function parseLayers(layers = 4) {
  const n = Number(layers);
  if (!Number.isInteger(n) || n < MIN_LAYERS || n > MAX_LAYERS) throw new Error(`layers 는 ${MIN_LAYERS}~${MAX_LAYERS} 정수여야 한다: ${layers}`);
  return n;
}

/**
 * 예상 비용(여유를 둔 추정 — 상한 보장 아님). 레이어별 과금은 문서에 없다 → 레이어 PNG 와 미리보기를 전부 이미지로 치고,
 * SVG 본문은 텍스트 출력 토큰 상한으로 더한다. 첫 청구서가 실제값이다.
 */
export function estimateCost({ size = "1K", layers = 4, inputImages = 0 } = {}) {
  const sz = parseSize(size);
  const n = parseLayers(layers);
  const images = n + 1; // 레이어 n 장 + 평면 미리보기 1장
  const imageUsd = images * PRICE.perImage[sz];
  const textUsd = (SVG_TEXT_TOKEN_BUDGET / 1e6) * PRICE.textOutPerM;
  const inputUsd = ((inputImages * INPUT_IMAGE_TOKENS) / 1e6) * PRICE.inputPerM;
  const usd = Math.ceil((imageUsd + textUsd + inputUsd) * SAFETY_MULTIPLIER * 1e4 - 1e-6) / 1e4;
  return {
    usd, model: MODEL, size: sz, layers: n,
    breakdown: { images, imageUsd: round4(imageUsd), svgTextUsd: round4(textUsd), inputUsd: round4(inputUsd) },
    note: `대략 추정(×${SAFETY_MULTIPLIER} 여유, 상한 보장 아님; thinking 토큰·레이어별 과금은 문서에 없다). SVG 레이어 과금은 문서에 별도 요율이 없다(텍스트 $${PRICE.textOutPerM}/1M·이미지 $${PRICE.imageOutPerM}/1M 공유). 요금 확인일 ${PRICING_CHECKED}.`,
  };
}

/** 승인 게이트. 승인 금액이 예상 비용 이상이어야 통과한다. */
function checkGate(estimate, approvedUsd) {
  const a = Number(approvedUsd);
  if (approvedUsd === undefined || approvedUsd === null || approvedUsd === "" || !Number.isFinite(a)) {
    return { ok: false, reason: `승인 금액이 없다. 예상 비용 $${estimate.usd} 을 사용자에게 보여 주고 승인받은 뒤 --approve-usd ${estimate.usd} 로 다시 실행한다.` };
  }
  if (a < estimate.usd) return { ok: false, reason: `승인 금액 $${a} 이 예상 비용 $${estimate.usd} 보다 작다. 생성하지 않는다.` };
  if (a > estimate.usd * MAX_APPROVAL_RATIO) return { ok: false, reason: `승인 금액 $${a} 이 예상 비용 $${estimate.usd} 의 ${MAX_APPROVAL_RATIO}배를 넘는다. 오입력으로 보고 막는다 — 사용자가 승인한 금액을 그대로 쓴다.` };
  return { ok: true };
}

/** 키 해석. 값은 호출자에게만 돌려주고 어디에도 출력하지 않는다. */
export function resolveKey(env = process.env, readFile = (p) => fs.readFileSync(p, "utf8")) {
  const direct = (env.GEMINI_API_KEY ?? "").trim();
  if (direct) return direct;
  const file = env.GEMINI_API_KEY_FILE;
  if (file) {
    try { return readFile(file).trim() || null; } catch { return null; }
  }
  return null;
}

const NO_KEY_GUIDE = [
  "GEMINI_API_KEY 가 없어 유료 SVG 경로를 건너뛴다. (무료 웹 경로는 그대로 쓸 수 있다.)",
  "키는 CredStore 에 등록한 뒤 creds_run 으로 자식 프로세스 env 에만 주입해 실행한다 — 값을 채팅·로그에 붙이지 않는다.",
  "키 발급·등록은 사용자만 할 수 있다(Gemini API 유료 티어 필요, 무료 티어 없음).",
].join("\n");

const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

function buildRequest({ prompt, size = "1K", layers = 4, files = [], key, readFile = (p) => fs.readFileSync(p) }) {
  const sz = parseSize(size);
  const n = parseLayers(layers);
  if (!prompt) throw new Error("--prompt 가 없다");
  const input = [{ type: "text", text: `${prompt}\n\nDecompose into ${n} named layers; keep text as editable text.` }];
  for (const f of files) {
    const mime = MIME[path.extname(f).toLowerCase()];
    if (!mime) throw new Error(`이미지 파일이 아니다: ${f}`);
    input.push({ type: "image", mime_type: mime, data: Buffer.from(readFile(f)).toString("base64") });
  }
  return {
    url: ENDPOINT,
    method: "POST",
    headers: { "x-goog-api-key": key, "Content-Type": "application/json", "Api-Revision": API_REVISION },
    // task 문자열(svg_layering)은 문서 요약 기준이다. 오너 승인 뒤 실호출 1건으로 확정한다.
    body: JSON.stringify({
      model: MODEL,
      input,
      generation_config: { image_config: { task: "svg_layering", image_size: sz }, thinking_level: "high" },
    }),
  };
}

const looksSvg = (s) => /^\s*(<\?xml[\s\S]*?\?>\s*)?<svg[\s>]/i.test(s);

/** 응답 → {svg, images[]}. 구조가 문서와 다르면 비운 채 돌려준다(호출자가 실패로 처리). */
function extractOutputs(resp) {
  const out = { svg: null, images: [] };
  const steps = Array.isArray(resp?.steps) ? resp.steps : [];
  for (const step of steps) {
    if (step?.type !== "model_output") continue;
    for (const c of step.content ?? []) {
      if (c?.type !== "image" && c?.type !== "text") continue;
      const mime = String(c.mime_type ?? "");
      if (/svg/i.test(mime) || (c.type === "text" && looksSvg(String(c.text ?? "")))) {
        const raw = c.text ?? (typeof c.data === "string" ? Buffer.from(c.data, "base64").toString("utf8") : "");
        if (looksSvg(raw)) out.svg = raw;
      } else if (c.type === "image" && c.data) {
        out.images.push({ mime: mime || "image/png", data: Buffer.from(c.data, "base64") });
      }
    }
  }
  return out;
}

const redact = (text, key) => (key ? String(text).split(key).join("[KEY]") : String(text));

function parseArgs(argv) {
  const o = { _: [], files: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--json") o.json = true;
    else if (a.startsWith("--")) {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${a} 에 값이 없다`);
      if (a === "--file") o.files.push(v); else o[a.slice(2)] = v;
    }
    else o._.push(a);
  }
  return o;
}

/** 테스트에서 fetch·env·출력을 주입한다. 실제 호출은 여기서만 일어난다. */
export async function main(argv, { env = process.env, fetchImpl = globalThis.fetch, log = console.log, err = console.error, readFile } = {}) {
  let args;
  try { args = parseArgs(argv); } catch (e) { err(`[nb3-svg] ${e.message}`); return EXIT.USAGE; }
  const cmd = args._[0];
  try {
    const est = (cmd === "estimate" || cmd === "generate")
      ? estimateCost({ size: args.size, layers: args.layers, inputImages: args.files.length })
      : null;
    if (cmd === "estimate") {
      log(args.json ? JSON.stringify(est) : `예상 비용 상한 $${est.usd} (${est.size}, 레이어 ${est.layers}) — ${est.note}`);
      return EXIT.OK;
    }
    if (cmd !== "generate") { err("사용법: estimate | generate --prompt ... --approve-usd N"); return EXIT.USAGE; }

    const gate = checkGate(est, args["approve-usd"]);
    if (!gate.ok) {
      err(`[nb3-svg] ${gate.reason}`);
      log(JSON.stringify({ gate: "blocked", estimateUsd: est.usd }));
      return EXIT.NOT_APPROVED;
    }

    const key = resolveKey(env);
    if (!key) { err(NO_KEY_GUIDE); return EXIT.NO_KEY; }

    try {
      const name = args.name ?? "nb3";
      if (!/^[A-Za-z0-9._-]+$/.test(name) || name.startsWith(".")) throw new Error(`--name 은 영문·숫자·._- 만 쓴다: ${name}`);
      const req = buildRequest({ prompt: args.prompt, size: args.size, layers: args.layers, files: args.files, key, readFile });
      const res = await fetchImpl(req.url, { method: req.method, headers: req.headers, body: req.body, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      if (!res.ok) { err(`[nb3-svg] 요청이 거부됐다 (HTTP ${res.status}): ${redact(await res.text(), key).slice(0, 300)}`); return EXIT.FAILED; }
      const body = await res.json();
      const parsed = extractOutputs(body);
      if (!parsed.svg && parsed.images.length === 0) {
        const raw = path.resolve(args.out ?? ".", `${name}_raw-response.json`);
        fs.mkdirSync(path.dirname(raw), { recursive: true });
        fs.writeFileSync(raw, redact(JSON.stringify(body), key)); // 이미 과금됐을 수 있다 — 응답을 버리지 않는다
        err(`[nb3-svg] 응답에서 SVG·이미지를 찾지 못했다. 응답 구조가 문서와 다를 수 있다 — 원본을 ${raw} 에 남겼다(과금됐을 수 있음). 성공으로 보고하지 않는다.`);
        return EXIT.FAILED;
      }
      if (!parsed.svg) err("[nb3-svg] 경고: SVG 없이 이미지만 왔다. 레이어 PNG 만 저장한다.");
      const dir = path.resolve(args.out ?? ".");
      fs.mkdirSync(dir, { recursive: true });
      const saved = [];
      if (parsed.svg) { const f = path.join(dir, `${name}.svg`); fs.writeFileSync(f, parsed.svg); saved.push(f); }
      parsed.images.forEach((im, i) => { const f = path.join(dir, `${name}_layer${i}.png`); fs.writeFileSync(f, im.data); saved.push(f); });
      log(JSON.stringify({ saved, svg: Boolean(parsed.svg), images: parsed.images.length, estimateUsd: est.usd, note: "실제 청구액은 첫 청구서로 확인" }));
      return EXIT.OK;
    } catch (e) {
      err(`[nb3-svg] ${redact(e?.message ?? e, key)}`);
      return EXIT.FAILED;
    }
  } catch (e) {
    err(`[nb3-svg] ${redact(e?.message ?? e, resolveKey(env))}`);
    return EXIT.USAGE;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
