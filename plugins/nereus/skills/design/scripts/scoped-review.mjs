import fs from "node:fs";
import os from "node:os";
import http from "node:http";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { AXES, parseCritique } from "./design-feedback.mjs";
import { scanGate } from "../../skill-audit/scripts/scan-gate.mjs";
import { resolveExecutable } from "../../../hooks/scripts/lib/exec.mjs";
import { fileHashes, recordRound } from "../../../hooks/scripts/lib/design.mjs";

const bundle = fileURLToPath(new URL("../assets/scoped-review/", import.meta.url));
const pins = {
  LICENSE: "02bb8c3b4e70190e3986c0404ad2fd8d639b4f534252d82379cc1b502b6d1812",
  "NOTICE.md": "01bf53e5d24d64e19e9e1c33b24c37cef0d314323df7bf678c6ba22d4528a115",
  "SKILL.md": "89fce76f417b3f929ed55bc5d3f9438d858c58e1de57b00e5f16381ab3911a1e",
};
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

function auditedRubric(cwd) {
  const searchPath = (process.env.PATH ?? process.env.Path ?? "").split(path.delimiter)
    .filter(entry => path.isAbsolute(entry)).join(path.delimiter);
  const installed = resolveExecutable("skillspector", { env: { PATH: searchPath, PATHEXT: ".EXE" } });
  if (!installed) throw Error("Install a trusted SkillSpector executable on PATH");
  const scanner = fs.realpathSync(installed);
  const relative = path.relative(cwd, scanner);
  if (relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative)) {
    throw Error("Choose a trusted scanner installed outside this project");
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nereus-review-"));
  try {
    const dir = path.join(tmp, "rubric");
    fs.mkdirSync(dir);
    if (fs.readdirSync(bundle).length !== Object.keys(pins).length) throw Error("Unexpected package contents");
    for (const [name, digest] of Object.entries(pins)) {
      const src = path.join(bundle, name);
      if (!fs.lstatSync(src).isFile()) throw Error("Invalid package entry: " + name);
      const bytes = fs.readFileSync(src);
      if (sha(bytes) !== digest) throw Error("Package digest mismatch: " + name);
      fs.writeFileSync(path.join(dir, name), bytes);
    }
    const report = path.join(tmp, "scan.json");
    const scan = spawnSync(scanner, ["scan", dir, "--no-llm", "--format", "json", "--output", report], { cwd: tmp, timeout: 120000, encoding: "utf8" });
    if (scan.error || scan.status !== 0) throw Error("SkillSpector failed: " + (scan.error?.message || scan.stderr || scan.status));
    const auditText = fs.readFileSync(report, "utf8");
    const audit = JSON.parse(auditText);
    const coverage = audit.analysis_completeness;
    if (!["2.13.7", "2.13.9"].includes(audit.metadata?.skillspector_version) || audit.metadata?.llm_requested !== false || audit.metadata?.has_executable_scripts !== false || !scanGate(audit).install || audit.suppressed_count !== 0 || audit.execution_successful !== true || coverage?.is_complete !== true || coverage.status !== "complete" || coverage.ledger_exceptions?.length !== 0 || coverage.fully_inspected_files !== Object.keys(pins).length) throw Error("Scoped review package blocked by SkillSpector");
    const rubric = fs.readFileSync(path.join(dir, "SKILL.md"), "utf8");
    if (sha(rubric) !== pins["SKILL.md"]) throw Error("Rubric changed during scan");
    return { rubric, auditText };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function projectFile(cwd, name) {
  const file = fs.realpathSync(path.resolve(cwd, name));
  const relative = path.relative(cwd, file);
  if (relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative) || !fs.statSync(file).isFile()) throw Error("Expected a project file: " + name);
  return relative.split(path.sep).join("/");
}

const levels = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
const fields = properties => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const responseSchema = axes => fields({
  assessment: { type: "string" },
  findings: { type: "array", items: fields({ severity: { enum: levels }, axis: { enum: Object.keys(axes) }, message: { type: "string" } }) },
  verdict: { enum: ["OK", "REVISE"] },
});

export function checkedReply(response, axes) {
  const choice = response.choices?.[0];
  if (response.choices?.length !== 1 || choice?.finish_reason !== "stop" || choice.message?.role !== "assistant" || choice.message.tool_calls || choice.message.refusal) throw Error("Incomplete inference");
  const { assessment, findings, verdict } = JSON.parse(choice.message.content);
  if (typeof assessment !== "string" || !assessment.trim() || /DEGRADED/i.test(assessment) || !Array.isArray(findings) || !["OK", "REVISE"].includes(verdict) || (!findings.length && verdict === "REVISE")) throw Error("Missing critique");
  const lines = findings.map(({ severity, axis, message }) => {
    if (!levels.includes(severity) || !Object.hasOwn(axes, axis) || typeof message !== "string" || !message.trim() || /[\r\n]|\[REVERSAL\]|VERDICT:/i.test(message)) throw Error("Invalid finding");
    return "- [" + severity + "][" + axis + "] " + message;
  });
  return { assessment, findings: [...lines, "VERDICT: " + verdict].join("\n") };
}

// A direct socket to loopback keeps ambient proxy and redirect configuration out of the request.
function localInference(port, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: "127.0.0.1", port, path: "/v1/chat/completions",
      method: "POST", agent: false, signal: AbortSignal.timeout(300000),
      headers: { "Content-Type": "application/json" } }, res => {
      res.on("error", reject);
      if (res.statusCode !== 200) {
        req.destroy();
        reject(Error("Local inference HTTP " + res.statusCode));
        return;
      }
      const chunks = [];
      let size = 0;
      res.on("data", chunk => {
        size += chunk.length;
        if (size > 4 * 1024 * 1024) req.destroy(Error("Local inference response too large"));
        else chunks.push(chunk);
      });
      res.on("end", () => resolve(Buffer.concat(chunks)));
    });
    req.on("error", reject);
    req.end(body);
  });
}

export async function scopedReview({ cwd, phase, brief, refImages, shots, files, port, model }) {
  const axes = AXES;
  cwd = fs.realpathSync(cwd);
  if (!["direction", "visual"].includes(phase)) throw Error("Choose direction or visual");
  if (phase === "visual" && !files.length) throw Error("Select target files with --files");
  const targets = files.map(f => projectFile(cwd, f));
  const hashes = fileHashes(cwd, targets);
  if (Object.values(hashes).includes("")) throw Error("Unreadable target file");
  const state = path.join(cwd, ".nereus");
  fs.mkdirSync(state, { recursive: true });
  if (fs.realpathSync(state) !== state) throw Error("Expected project-local state directory");
  const ledger = path.join(state, "design-feedback.json");
  if (fs.lstatSync(ledger, { throwIfNoEntry: false })?.isSymbolicLink()) throw Error("Expected project-local round ledger");
  // A failed rerun must not leave a previous successful review as the latest result.
  const attempt = randomUUID();
  recordRound(cwd, { phase, attempt, source: "nereus-scoped", verdict: "PENDING", files: hashes });
  if (!/^\d+$/.test(port) || +port < 1 || +port > 65535 || !model?.trim()) throw Error("Specify the trusted local inference server with --port and --model");
  if (phase === "direction" && (!brief || shots.length || files.length)) throw Error("direction needs --brief and optional --ref-image");
  if (phase === "visual" && (!files.length || brief || refImages.length || !shots.length)) throw Error("visual needs --files and --shot");
  const inputs = {};
  function readInput(name, limit) {
    const f = projectFile(cwd, name);
    if (fs.statSync(path.join(cwd, f)).size > limit) throw Error("Input too large: " + f);
    const bytes = fs.readFileSync(path.join(cwd, f));
    inputs[f] = sha(bytes);
    return bytes;
  }
  const instruction = phase === "direction"
    ? "Shape the proposed surface. Begin with a concrete brief covering the audience, primary action, hierarchy, states, and open decisions. Then critique that direction. Attached reference images depict the inspiration, not the proposed surface. Brief:\n" + readInput(brief, 131072).toString("utf8")
    : "Independently assess the rendered target in these screenshots (" + shots.map(s => s.width + "px").join(", ") + "). Begin with what you see and identify the location and impact of each defect. Distinguish observations from behavior requiring interactive testing.";
  const prompt = [instruction, ...Object.values(axes), "Return a JSON object with assessment, findings and verdict. In assessment give the brief (direction) or visible observations (visual). In findings give severity, axis and message for each issue. Base severity on impact on the user's task."].join("\n");
  const content = [{ type: "text", text: prompt }];
  if (shots.some(s => !Number.isSafeInteger(s.width) || s.width < 1)) throw Error("Expected --shot width:path");
  for (const { path: image, width } of [...refImages.map(path => ({ path })), ...shots]) {
    const bytes = readInput(image, 8 * 1024 * 1024);
    if (bytes.length < 33 || !bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ||
        bytes.toString("ascii", 12, 16) !== "IHDR" || !bytes.readUInt32BE(20)) throw Error("Expected PNG: " + image);
    if (width !== undefined && bytes.readUInt32BE(16) !== width) throw Error("Screenshot width mismatch: " + image);
    content.push({ type: "image_url", image_url: { url: "data:image/png;base64," + bytes.toString("base64") } });
  }
  const { rubric, auditText } = auditedRubric(cwd);
  const folder = fs.mkdtempSync(path.join(cwd, ".nereus", "critique-"));
  fs.writeFileSync(path.join(folder, "scan.json"), auditText);
  const report = path.relative(cwd, path.join(folder, "response.json")).split(path.sep).join("/");
  const [shapeGuide, visualGuide] = rubric.split("\n## Visual assessment\n");
  const system = phase === "direction" ? shapeGuide : visualGuide;
  const raw = await localInference(port, JSON.stringify({ model, messages: [{ role: "system", content: system }, { role: "user", content }], response_format: { type: "json_schema", json_schema: { name: "critique", strict: true, schema: responseSchema(axes) } }, temperature: 0, max_tokens: 3000 }));
  fs.writeFileSync(path.join(cwd, report), raw);
  const response = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  if (typeof response.model !== "string" || !response.model.trim()) throw Error("Response model missing");
  const { assessment, findings } = checkedReply(response, axes);
  const critique = assessment + "\n" + findings;
  if (JSON.stringify(hashes) !== JSON.stringify(fileHashes(cwd, targets))) throw Error("Target changed during review");
  const parsed = parseCritique(findings);
  const round = recordRound(cwd, { phase, attempt, source: "nereus-scoped", verdict: parsed.verdict, blocking: parsed.blocking.length,
    files: hashes, notes: parsed.summary, report: { path: report, hash: sha(raw), scanHash: sha(auditText), model: response.model, requestedModel: model, inputs, rubric: pins["SKILL.md"] } });
  return { round, critique };
}

if (process.argv[1] && pathToFileURL(fs.realpathSync(process.argv[1])).href === import.meta.url) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        port: { type: "string" }, model: { type: "string" }, brief: { type: "string" },
        "ref-image": { type: "string", multiple: true, default: [] },
        shot: { type: "string", multiple: true, default: [] }, files: { type: "string" },
      },
    });
    const [phase] = positionals;
    if (positionals.length !== 1 || !["direction", "visual"].includes(phase)) throw Error("Choose direction or visual");
    const shots = values.shot.map(value => {
      const match = /^(\d+):(.+)$/.exec(value);
      if (!match) throw Error("Expected --shot width:path");
      return { width: Number(match[1]), path: match[2] };
    });
    const result = await scopedReview({ cwd: process.cwd(), phase, port: values.port, model: values.model,
      brief: values.brief, refImages: values["ref-image"], shots, files: values.files?.split(",").map(f => f.trim()) ?? [] });
    console.log(result.critique, "\n" + result.round.report.path);
    process.exitCode = result.round.blocking ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
