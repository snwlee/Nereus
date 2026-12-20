// Register each case separately so the host runner owns fixtures, retries and traces.
const sequences = new Map([
  ["normal", ["submit", "release"]],
  ["rapid-submit", ["submit", "pending", "submit", "release"]],
  ["leave", ["submit", "pending", "leave", "release", "returnToFlow"]],
  ["restart", ["submit", "pending", "stop", "release", "restart"]],
  ["reconnect", ["offline", "submit", "queued", "online", "release"]],
]);

export function flowCases(flow, risks) {
  if (typeof flow !== "string" || !flow.trim() || !Array.isArray(risks)) {
    throw new TypeError("Expected a flow name and an array of risks");
  }
  const selected = ["normal", ...risks];
  if (new Set(selected).size !== selected.length) throw new Error("Duplicate scenario");
  return selected.map(risk => {
    const sequence = sequences.get(risk);
    if (!sequence) throw new Error(`Unknown risk: ${risk}`);
    const steps = [...sequence, "verify"];
    return {
      name: `${flow} / ${risk}`,
      risk,
      steps: [...steps],
      async run(driver) {
        if (typeof driver?.cleanup !== "function") throw new Error("Missing step: cleanup");
        try {
          for (const step of steps) {
            if (typeof driver[step] !== "function") throw new Error(`Missing step: ${step}`);
          }
          for (const step of steps) await perform(driver, step);
        } finally {
          await driver.cleanup();
        }
      },
    };
  });
}

// Bind one explicitly selected, discover-flows generated task to the runner.
// Never evaluate commands or infer risks from the contents of tasks.md.
export function registeredFlowCases(tasks, id, risks) {
  if (typeof id !== "string" || !/^(?:UI|GET|POST|PUT|PATCH|DELETE) \/[\w/:.{}-]*$/.test(id)) {
    throw new Error("Invalid flow id");
  }
  let fenced = false;
  for (const line of tasks.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (!fenced && line.trimEnd() === `- [ ] E2E ${id} [flow]`) {
      return flowCases(id, risks).map(c => ({ ...c, flow: id }));
    }
  }
  throw new Error("Missing open [flow] task: " + id);
}

function perform(driver, step) {
  switch (step) {
    case "submit": return driver.submit();
    case "pending": return driver.pending();
    case "release": return driver.release();
    case "leave": return driver.leave();
    case "returnToFlow": return driver.returnToFlow();
    case "stop": return driver.stop();
    case "restart": return driver.restart();
    case "offline": return driver.offline();
    case "queued": return driver.queued();
    case "online": return driver.online();
    case "verify": return driver.verify();
    default: throw new Error("Unknown step: " + step);
  }
}
