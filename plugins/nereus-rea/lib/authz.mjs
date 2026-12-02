// 권한 기록(.nereus/rea/authorization.json) 검증과 범위 판정.
// 기록은 사람이 `authz init` 으로 만든다. 여기서는 내용이 갖춰졌는지만 본다 — 사실인지는 사람의 몫이다.
import path from "node:path";

const BASIS = new Set(["owned", "licensed", "sanctioned", "interop"]);
const MODE = new Set(["static", "runtime"]);
const REQUIRED = ["requester", "approver", "reference", "purpose", "expires", "recordedAt"];
const DAY = 864e5;

const PROTECTION = /라이선스|license|drm|안티\s?치트|anti-?cheat|무결성|integrity|복제\s?방지|copy\s?protection|활성화|activation|인증|serial/i;
const DEFEAT = /우회|회피|무력화|해제|제거|bypass|circumvent|disable|remove|patch\s?out|crack/i;
const ALONE = /크랙|키젠|keygen|cracking|warez|치트\s?(제작|개발)|cheat\s?(engine|hack)/i;

/** 보호 장치 무력화가 목적인지. "안티치트 점검"·"라이선스 표기 확인" 같은 말은 걸리지 않는다. */
export function isForbiddenPurpose(text) {
  const t = String(text ?? "");
  return ALONE.test(t) || (PROTECTION.test(t) && DEFEAT.test(t));
}

function parseDay(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s ?? ""))) return null;
  const d = Date.parse(`${s}T00:00:00.000Z`);
  // V8 은 2027-02-30 을 3월 2일로 넘긴다 — 되돌려 같아야 실제 날짜다.
  return Number.isNaN(d) || new Date(d).toISOString().slice(0, 10) !== s ? null : d;
}

const norm = (s) => String(s ?? "").trim().toLowerCase();

/**
 * @param {object} record
 * @param {{now?: Date}} [opts]
 * @returns {{ok:boolean, reasons:string[]}}
 */
export function validate(record, { now = new Date() } = {}) {
  const r = record ?? {};
  const reasons = [];
  if (!BASIS.has(r.basis)) reasons.push("basis 는 owned·licensed·sanctioned·interop 중 하나여야 한다");
  if (!MODE.has(r.mode)) reasons.push("mode 는 static·runtime 중 하나여야 한다");
  for (const k of REQUIRED) if (!String(r[k] ?? "").trim()) reasons.push(`${k} 가 비어 있다`);
  if (!Array.isArray(r.targets) || r.targets.length === 0) reasons.push("targets 가 하나 이상 있어야 한다");
  if (r.basis !== "owned" && norm(r.approver) && norm(r.approver) === norm(r.requester)) reasons.push("승인자는 요청자와 달라야 한다(본인 소유가 아니면)");
  const exp = parseDay(r.expires);
  const rec = parseDay(r.recordedAt);
  if (r.expires && exp === null) reasons.push("expires 는 YYYY-MM-DD");
  if (r.recordedAt && rec === null) reasons.push("recordedAt 은 YYYY-MM-DD");
  if (exp !== null && now.getTime() > exp + DAY - 1) reasons.push(`만료됐다(${r.expires})`);
  if (exp !== null && rec !== null && exp - rec > 366 * DAY) reasons.push("기록일과 만료일 차이는 366일 이하");
  if (isForbiddenPurpose(r.purpose)) reasons.push("보호 장치 무력화 목적은 기록할 수 없다");
  return { ok: reasons.length === 0, reasons };
}

/**
 * value 가 roots 중 하나와 같거나 그 아래인지. `..` 를 정리하고 구분자 경계로 비교한다.
 * @param {string} value
 * @param {{roots:string[], cwd:string, platform?:string}} opts
 */
export function inScope(value, { roots, cwd, platform = process.platform }) {
  const win = platform === "win32";
  const p = win ? path.win32 : path.posix;
  // Windows·macOS 기본 파일시스템은 대소문자를 가리지 않는다.
  const fold = (s) => (win || platform === "darwin" ? s.toLowerCase() : s);
  const v = fold(p.resolve(cwd, String(value)));
  return roots.some((root) => {
    const r = fold(p.resolve(cwd, String(root)));
    return v === r || v.startsWith(r.endsWith(p.sep) ? r : r + p.sep);
  });
}

/** http·https 만 `scheme://host[:port]`. 그 밖은 null. */
export function originOf(url) {
  try {
    const u = new URL(String(url));
    return u.protocol === "http:" || u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
}
