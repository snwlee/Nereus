import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { designGate, recordRound, readRounds } from "../../plugins/nereus/hooks/scripts/lib/design.mjs";

import { expect, it } from "vitest";
import { checkedReply, scopedReview } from "../../plugins/nereus/skills/design/scripts/scoped-review.mjs";

it("requires a completed text-only inference with a substantive report and one verdict", () => {
  const response = (content, finish_reason = "stop") => ({ choices: [{ finish_reason, message: { role: "assistant", content } }] });
  const body = JSON.stringify({ assessment: "Visible title.", findings: [], verdict: "OK" });
  expect(() => checkedReply(response("VERDICT: OK"))).toThrow();
  expect(() => checkedReply(response(body, "length"))).toThrow();
  expect(() => checkedReply(response(body.replace('"OK"', '"REVISE"')))).toThrow();
  expect(checkedReply(response(body))).toEqual({ assessment: "Visible title.", findings: "VERDICT: OK" });
});

it("checks both originals during finish and refuses a failed repeat review", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "nereus-rounds-"));
  try {
    const folder = path.join(root, ".nereus", "critique-example");
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(root, "brief.md"), "brief");
    const original = path.join(folder, "response.json");
    const audit = path.join(folder, "scan.json");
    fs.writeFileSync(original, "response");
    fs.writeFileSync(audit, "scan");
    const hash = (text: string) => createHash("sha256").update(text).digest("hex");
    const evidence = { source: "nereus-scoped", verdict: "OK", blocking: 0,
      report: { path: path.relative(root, original), hash: hash("response"), scanHash: hash("scan"), inputs: { "brief.md": hash("brief") } } };
    const files = { "target.html": "abc" };
    const gate = () => designGate({ touched: [{ file: "target.html" }], created: ["target.html"], hashes: files, rounds: readRounds(root) });
    expect(gate().pass).toBe(false);
    recordRound(root, { ...evidence, phase: "visual", files });
    expect(gate().pass).toBe(false);
    recordRound(root, { ...evidence, phase: "direction" });
    expect(gate().pass).toBe(true);
    fs.writeFileSync(original, "changed");
    expect(gate().pass).toBe(false);
    fs.writeFileSync(original, "response");
    fs.unlinkSync(audit);
    expect(gate().pass).toBe(false);
    fs.writeFileSync(audit, "scan");
    fs.writeFileSync(path.join(root, "brief.md"), "new direction");
    expect(gate().pass).toBe(false);
    fs.writeFileSync(path.join(root, "brief.md"), "brief");
    expect(gate().pass).toBe(true);
    recordRound(root, { phase: "visual", source: "nereus-scoped", verdict: "PENDING", files });
    expect(gate().pass).toBe(false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

it("prevents an older concurrent response from completing a superseding direction", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "nereus-order-"));
  try {
    const phase = { phase: "direction", source: "nereus-scoped" };
    recordRound(root, { ...phase, attempt: "first", verdict: "PENDING" });
    recordRound(root, { ...phase, attempt: "second", verdict: "PENDING" });
    expect(() => recordRound(root, { ...phase, attempt: "first", verdict: "OK" })).toThrow("superseded");
    const gate = designGate({ touched: [{ file: "new.html" }], created: ["new.html"], rounds: readRounds(root) });
    expect(gate.findings.some(f => f.category === "design_direction_invalid")).toBe(true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

it("records a failed visual attempt before rejecting missing or mismatched screenshots", async () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "nereus-shots-"));
  try {
    fs.writeFileSync(path.join(cwd, "index.html"), "<main>Hello</main>");
    const opts = { cwd, phase: "visual", files: ["index.html"], refImages: [], port: "1", model: "unused" };
    await expect(scopedReview({ ...opts, shots: [] })).rejects.toThrow("--shot");
    const png = Buffer.alloc(33);
    Buffer.from("89504e470d0a1a0a", "hex").copy(png);
    png.write("IHDR", 12);
    png.writeUInt32BE(320, 16);
    png.writeUInt32BE(1, 20);
    fs.writeFileSync(path.join(cwd, "screen.png"), png);
    const shots = [320, 768].map(width => ({ width, path: "screen.png" }));
    await expect(scopedReview({ ...opts, shots })).rejects.toThrow("width mismatch");
    expect(readRounds(cwd).map(r => r.verdict)).toEqual(["PENDING", "PENDING"]);
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});
