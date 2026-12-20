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
          for (const step of steps) await driver[step]();
        } finally {
          await driver.cleanup();
        }
      },
    };
  });
}
