// nereus-rea CLI. `authz init`·`parity sign` 은 사람이 실행한다 — 에이전트가 부르면 게이트 훅이 막는다.
//   node <nereus-rea>/lib/cli.mjs authz init --basis owned --requester 나 --approver 나 --reference 자체 \
//        --purpose "우리 앱 동작 확인" --mode static --target ./dist/app --expires 2027-03-01
//   node <nereus-rea>/lib/cli.mjs authz check | parity verdict | parity sign --by 나 | node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { validate, originOf } from "./authz.mjs";
import { verdict, hashItems } from "./parity.mjs";
import { nodeOk, NODE_RANGE } from "./rea-tools.mjs";

const OPTIONS = {
  root: { type: "string" },
  basis: { type: "string" },
  requester: { type: "string" },
  approver: { type: "string" },
  reference: { type: "string" },
  purpose: { type: "string" },
  mode: { type: "string" },
  target: { type: "string", multiple: true },
  aux: { type: "string", multiple: true },
  output: { type: "string", multiple: true },
  origin: { type: "string", multiple: true },
  expires: { type: "string" },
  by: { type: "string" },
  force: { type: "boolean" },
  verify: { type: "boolean" },
};

const out = (obj) => process.stdout.write(`${JSON.stringify(obj, null, 2)}\n`);
const fail = (msg) => { process.stderr.write(`${msg}\n`); return 1; };
const reaDir = (root) => path.join(root, ".nereus", "rea");

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

/** 대상 하나: URL 은 {url}, 파일은 sha256, 디렉터리는 kind dir. 없는 경로는 예외. */
function targetOf(value, root) {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    if (!originOf(value)) throw new Error(`http·https URL 만 대상이 된다: ${value}`);
    return { url: value };
  }
  const abs = path.resolve(root, value);
  const st = fs.statSync(abs, { throwIfNoEntry: false });
  if (!st) throw new Error(`대상 경로가 없다: ${abs}`);
  return st.isDirectory() ? { path: abs, kind: "dir" } : { path: abs, sha256: sha256(abs) };
}

/** .nereus·.nereus/rea 가 심볼릭 링크면 다른 곳에 기록이 쓰인다 — 거부한다. */
function linkedDir(root) {
  for (const d of [path.join(root, ".nereus"), reaDir(root)]) {
    const st = fs.lstatSync(d, { throwIfNoEntry: false });
    if (st?.isSymbolicLink()) return d;
  }
  return null;
}

function authzInit(v, root) {
  const link = linkedDir(root);
  if (link) return fail(`심볼릭 링크라 쓰지 않는다: ${link} — 실제 디렉터리로 바꾼 뒤 다시 실행한다`);
  const file = path.join(reaDir(root), "authorization.json");
  if (fs.existsSync(file) && !v.force) return fail(`이미 기록이 있다: ${file} (덮으려면 --force)`);
  const missing = ["basis", "requester", "approver", "reference", "purpose", "mode", "expires"].filter((k) => !v[k]);
  if (!v.target?.length) missing.push("target");
  if (missing.length) return fail(`필수 인자 누락: ${missing.map((k) => `--${k}`).join(" ")}`);
  let targets;
  try { targets = v.target.map((t) => targetOf(t, root)); } catch (e) { return fail(e.message); }
  const record = {
    version: 1,
    basis: v.basis, requester: v.requester, approver: v.approver, reference: v.reference, purpose: v.purpose, mode: v.mode,
    targets,
    aux: (v.aux ?? []).map((p) => path.resolve(root, p)),
    outputs: (v.output ?? []).map((p) => path.resolve(root, p)),
    origins: (v.origin ?? []).map((o) => originOf(o)).filter(Boolean),
    expires: v.expires,
    recordedAt: new Date().toISOString().slice(0, 10),
    rea: ">=7.0.0 <8.0.0",
  };
  const check = validate(record);
  if (!check.ok) return fail(`기록할 수 없다: ${check.reasons.join("; ")}`);
  fs.mkdirSync(reaDir(root), { recursive: true });
  const ignore = path.join(reaDir(root), ".gitignore");
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, "*\n");
  fs.writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
  out(record);
  return 0;
}

/** 없으면 undefined, 깨졌으면 {error}. */
function readJson(file) {
  let raw;
  try { raw = fs.readFileSync(file, "utf8"); } catch (e) { return e?.code === "ENOENT" ? undefined : { error: e.message }; }
  try { return JSON.parse(raw); } catch (e) { return { error: e.message }; }
}

/** 기록된 파일 대상의 sha256 을 다시 잰다. 기록 뒤 대상이 바뀌었는지. */
function verifyTargets(record) {
  const reasons = [];
  for (const t of record.targets ?? []) {
    if (!t?.sha256) continue;
    if (!fs.existsSync(t.path)) reasons.push(`대상이 없다: ${t.path}`);
    else if (sha256(t.path) !== t.sha256) reasons.push(`sha256 불일치 — 기록 뒤 대상이 바뀌었다: ${t.path}`);
  }
  return reasons;
}

function authzCheck(v, root) {
  const record = readJson(path.join(reaDir(root), "authorization.json"));
  let r;
  if (!record) r = { ok: false, reasons: ["권한 기록이 없다"] };
  else if (record.error) r = { ok: false, reasons: [`권한 기록을 읽을 수 없다: ${record.error}`] };
  else {
    r = validate(record);
    if (v.verify) { const bad = verifyTargets(record); if (bad.length) r = { ok: false, reasons: [...r.reasons, ...bad] }; }
  }
  out(r);
  return r.ok ? 0 : 1;
}

function parityVerdict(root) {
  const parity = readJson(path.join(reaDir(root), "parity.json"));
  if (!parity) { out({ done: false, reasons: ["parity.json 없음"] }); return 1; }
  if (parity.error) { out({ done: false, reasons: [`parity.json 을 읽을 수 없다: ${parity.error}`] }); return 1; }
  const v = verdict({ items: parity.items, reviews: parity.reviews, signature: readJson(path.join(reaDir(root), "parity.signature.json")) });
  out(v);
  return v.done ? 0 : 1;
}

function paritySign(v, root) {
  if (!v.by) return fail("필수 인자 누락: --by");
  if (linkedDir(root)) return fail("`.nereus` 가 심볼릭 링크라 쓰지 않는다");
  const parity = readJson(path.join(reaDir(root), "parity.json"));
  if (!parity) return fail("parity.json 이 없다 — 항목을 먼저 적는다");
  if (parity.error) return fail(`parity.json 을 읽을 수 없다: ${parity.error}`);
  const sig = { by: v.by, at: new Date().toISOString(), itemsHash: hashItems(parity.items) };
  fs.writeFileSync(path.join(reaDir(root), "parity.signature.json"), `${JSON.stringify(sig, null, 2)}\n`);
  out(sig);
  return 0;
}

/** @param {string[]} argv */
function main(argv) {
  let parsed;
  try { parsed = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true }); } catch (e) { return fail(e.message); }
  const { values: v, positionals: [cmd, sub] } = parsed;
  // "authz init" 처럼 한 인자로 묶인 명령은 게이트의 위치 인자 판정을 피한다 — 받지 않는다.
  if ([cmd, sub].some((x) => typeof x === "string" && /\s/.test(x))) return fail("명령은 따로 쓴다: authz init (한 인자로 묶지 않는다)");
  const root = path.resolve(v.root ?? process.cwd());
  const key = sub ? `${cmd} ${sub}` : cmd;
  switch (key) {
    case "authz init": return authzInit(v, root);
    case "authz check": return authzCheck(v, root);
    case "parity verdict": return parityVerdict(root);
    case "parity sign": return paritySign(v, root);
    case "node": {
      const ok = nodeOk(process.version);
      out({ version: process.version, ok, required: NODE_RANGE });
      return ok ? 0 : 1;
    }
    default:
      return fail("명령: authz init | authz check | parity verdict | parity sign | node");
  }
}

function invokedDirectly() {
  if (!process.argv[1]) return false;
  try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; }
}

if (invokedDirectly()) {
  process.exitCode = main(process.argv.slice(2));
}
