// 재구현 동등성 체크리스트 판정 — 권고다(코어 finish 에 끼어들 확장점이 없다).
// 항목은 사람이 서명하고(parity.signature.json, 훅이 에이전트 쓰기를 막는다), 리뷰는 에이전트가 쌓는다.
import crypto from "node:crypto";

function sorted(v) {
  if (Array.isArray(v)) return v.map(sorted);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])]));
  return v;
}

/** 키 정렬 JSON 의 sha256. */
export function hashItems(items) {
  return crypto.createHash("sha256").update(JSON.stringify(sorted(items ?? []))).digest("hex");
}

function later(a, b) {
  const x = Date.parse(a);
  const y = Date.parse(b);
  // 실제 시각만 순서로 친다 — "a"/"b"·1/2 는 아니다.
  const iso = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v);
  return iso(a) && iso(b) && !Number.isNaN(x) && !Number.isNaN(y) && y > x;
}

const musts = (items) => (items ?? []).filter((i) => i.tier === "must");

/** 근거 없는 pass 는 fail 이다. */
function passed(result) {
  return result?.status === "pass" && typeof result.evidence === "string" && result.evidence.trim() !== "";
}

/** 필수 중 통과 비율. 필수가 없으면 null. */
export function score(items, review) {
  const m = musts(items);
  if (m.length === 0) return null;
  return m.filter((i) => passed(review?.results?.[i.id])).length / m.length;
}

/**
 * @param {{items:object[], reviews:object[], signature?:{itemsHash?:string}}} p
 * @returns {{done:boolean, score:number|null, stalled:boolean, needsHuman:string[], reasons:string[]}}
 */
export function verdict({ items, reviews = [], signature }) {
  const reasons = [];
  const m = musts(items);
  const last = reviews.at(-1);
  const s = last ? score(items, last) : null;
  const needsHuman = last ? m.filter((i) => last.results?.[i.id]?.status === "untestable").map((i) => i.id) : [];

  const signed = Boolean(signature?.itemsHash) && signature.itemsHash === hashItems(items);
  if (!signed) reasons.push(signature ? "서명 뒤 항목이 바뀌었다 — 사람이 다시 서명해야 한다" : "사람의 서명이 없다");
  if (m.length === 0) reasons.push("필수 항목이 없다");
  const lastTwo = reviews.slice(-2);
  // 한 번에 두 줄을 써서 "연속 두 번"을 만들지 못하게: 시각이 달라야 하고 앞으로 가야 한다.
  const ordered = lastTwo.length === 2 && later(lastTwo[0].at, lastTwo[1].at);
  if (lastTwo.length === 2 && !ordered) reasons.push("마지막 두 리뷰의 시각이 같거나 거꾸로다 — 한 번으로 센다");
  const twice = ordered && lastTwo.every((r) => score(items, r) === 1);
  if (!twice) reasons.push("마지막 두 리뷰가 모두 필수 전부 통과여야 한다");
  if (needsHuman.length) reasons.push(`검증 불가 필수 항목은 사람이 판정한다: ${needsHuman.join(", ")}`);

  let stalled = false;
  if (reviews.length >= 3 && s !== null && s < 1) {
    const before = score(items, reviews.at(-3));
    stalled = before !== null && s <= before;
  }
  if (stalled) reasons.push("세 리뷰 동안 점수가 오르지 않았다 — 접근을 바꾸거나 사람에게 묻는다");

  return { done: signed && m.length > 0 && twice && needsHuman.length === 0, score: s, stalled, needsHuman, reasons };
}
