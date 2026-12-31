import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const version = /^noca 0\.0\.2 \(commit: 0807956d52a0da2664259973ceb5d1e9122dd00f, built: [^)]+\)$/;
const approval = ["--isolated-test-only", "--approved", "--cost-approved"];
const identifier = /^[a-z0-9][a-z0-9-]{0,62}$/;

export function execute(args) {
  const [box, vm, task, query, mode = "dry-run", ...flags] = args;
  const required = mode === "run" ? approval : [];
  if (![box, vm, task].every(id => typeof id === "string" && identifier.test(id))
      || typeof query !== "string" || !query.trim() || query.length > 1000
      || query.trimStart().startsWith("-") || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(query)
      || !["dry-run", "check", "run"].includes(mode)
      || flags.length !== required.length || flags.some((flag, i) => flag !== required[i])) {
    return "blocked-input";
  }
  if (mode === "dry-run") return mode;

  const options = {
    encoding: "utf8", timeout: 30_000, maxBuffer: 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"], shell: false,
  };
  function output(result) {
    if (result.error || result.status !== 0) throw new Error("CLI failed");
    return result.stdout.trim();
  }
  let failure = "blocked-version";
  try {
    if (!version.test(output(spawnSync("noca", ["version"], options)))) return failure;
    failure = "blocked-vm";
    const targets = JSON.parse(output(spawnSync("noca", ["vm", "list", "-o", "json"], options))).vms.filter(v =>
      v.id === vm || v.display_name === vm || v.linked_sandbox === box);
    const [target] = targets;
    if (targets.length !== 1 || target.id !== vm || target.display_name !== vm
        || target.kind !== "multipass" || target.status !== "ready"
        || target.linked_sandbox !== box) return failure;

    failure = "blocked-services";
    const health = JSON.parse(output(spawnSync("noca", ["vm", "services", "status", vm, "-o", "json"], options)));
    if (health.vm !== vm || health.state !== "running" || health.error) return failure;

    failure = "blocked-sandbox";
    const links = JSON.parse(output(spawnSync("noca", ["sandbox", "list", "-o", "json"], options))).bindings.filter(b => b.vm_id === vm || b.sandbox_id === box);
    if (links.length !== 1 || links[0].vm_id !== vm || links[0].sandbox_id !== box) return failure;
    const s = JSON.parse(output(spawnSync("noca", ["sandbox", "status", box, "-o", "json"], options))).sandbox;
    if (s.id !== box || s.linked_vm !== vm || s.state !== "ready" || s.interface !== "regular"
        || s.agent_runtime !== "native" || !s.openshell_object_id?.trim()
        || s.image_verification_skipped || s.last_error) return failure;
    if (mode === "check") return "ready-unverified";

    // A timeout can occur after dispatch. Never retry or infer QA success.
    failure = "submission-unknown";
    const receipt = output(spawnSync("noca", ["task", "start", box, "--task-id", task, "--query", query], options));
    const match = /^Started harness task ([a-z0-9-]+) in sandbox ([a-z0-9-]+)$/.exec(receipt);
    return match && match[1] === task && match[2] === box ? "started-unverified" : failure;
  } catch {
    return failure;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = execute(process.argv.slice(2));
  console.log(JSON.stringify({ result, verified: false }));
  if (result.startsWith("blocked-") || result === "submission-unknown") process.exitCode = 1;
}
