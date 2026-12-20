import { expect, it } from "vitest";
import { gateReport } from "../../plugins/nereus/skills/finish/scripts/gate.mjs";

function report(before: string[], after: string[], file = "src/a.test.ts") {
  const diff = [`diff --git a/${file} b/${file}`, "@@ -1 +1 @@",
    ...before.map(l => "-" + l), ...after.map(l => "+" + l)].join("\n");
  return gateReport({ diff, evidence: { status: "FRESH", passing: true, command: "test" }, exclude: ["tests/**"] });
}

const old = "expect(result).toEqual(42)";
it.each([
  ["", "단언 삭제"],
  ["expect(result).toEqual(43)", "기대값 변경"],
  ["expect(result).toBeTruthy()", "검증 완화"],
  ["expect(result).not.toEqual(42)", "검증 완화"],
])("reports %s separately even in fixture-excluded test directories", (next, reason) => {
  const r = report([old], next ? [next] : [], "tests/a.ts");
  expect(r.pass).toBe(true);
  for (const part of ["별도 리뷰", "tests/a.ts", old, next, reason, "Ruling"]) expect(r.markdown).toContain(part);
});

it("matches moved assertions once and keeps duplicate removals", () => {
  expect(report([old, old], [old]).reviews).toHaveLength(1);
  expect(report([old, "assert.ok(x)"], ["assert.ok(x)", " expect( result ).toEqual(42); // moved"]).reviews).toEqual([]);
});

it("keeps literal whitespace and detects Python and Java changes", () => {
  expect(report(["assert x == 'a b'"], ["assert x == 'ab'"], "test_api.py").reviews).toHaveLength(1);
  expect(report(["assertEquals(2, n);"], ["assertTrue(n > 0);"], "FooTest.java").reviews).toHaveLength(1);
});

it("ignores additions, comments, non-tests and subject renames", () => {
  expect(report([], [old]).reviews).toEqual([]);
  expect(report(["// " + old], []).reviews).toEqual([]);
  expect(report([old], [], "src/a.ts").reviews).toEqual([]);
  expect(report([old], ["expect(actual).toEqual(42)"]).reviews).toEqual([]);
});

it("still blocks disabled tests", () => {
  expect(report([old], ["it.skip('case', fn)"]).pass).toBe(false);
});

it("ignores line wrapping and stronger equality checks", () => {
  expect(report([old], ["expect(result)", "  .toEqual(42);"]).reviews).toEqual([]);
  expect(report([old], ["expect(result).toStrictEqual(42)"]).reviews).toEqual([]);
});

it("reports a changed argument inside an unchanged multiline matcher", () => {
  const diff = "diff --git a/x.test.ts b/x.test.ts\n@@ -4,3 +4,3 @@\n expect(result).toEqual(\n-  42\n+  43\n );";
  const r = gateReport({ diff, evidence: { status: "STALE" } });
  expect(r.pass).toBe(false);
  expect(r.reviews).toHaveLength(1);
  expect(r.markdown).toContain("기대값 변경");
});

it("does not mistake a constant replacement for a rename", () => {
  expect(report(["expect(valid).toBe(true)"], ["expect(true).toBe(true)"]).reviews).toHaveLength(1);
});

it("keeps the last assertion before a closing block and deduplicates staged patches", () => {
  const patch = "diff --git a/x.test.ts b/x.test.ts\n@@ -2,2 +2 @@\n-  expect(result).toEqual(42);\n });\n";
  const r = gateReport({ diff: patch + "\n" + patch, evidence: { status: "MISSING" } });
  expect(r.reviews).toHaveLength(1);
  expect(r.reviews[0].before).toBe(old + ";");
  expect(r.pass).toBe(false);
});
