import { expect, it } from "vitest";
import { flowCases } from "../../plugins/nereus/skills/e2e/scripts/flow-cases.mjs";

// Local save screen. The store cannot finish a write until the test releases it.
function screen(lock: boolean) {
  const gate = Promise.withResolvers<void>();
  const pending: Promise<void>[] = [];
  const rows: string[] = [];
  let busy = false;
  return {
    submit() {
      if (lock && busy) return;
      busy = true;
      pending.push(gate.promise.then(() => { rows.push("draft"); busy = false; }));
    },
    pending() { expect(busy).toBe(true); },
    async release() { gate.resolve(); await Promise.all(pending); },
    verify() { expect(rows, `saved rows: ${rows.length}`).toEqual(["draft"]); },
    cleanup() { gate.resolve(); },
  };
}

for (const scenario of flowCases("T3", ["rapid-submit"])) {
  it(scenario.name + " fixed", async () => {
    await scenario.run(screen(true));
  });
  it(scenario.name + " buggy", async () => {
    const result = scenario.run(screen(false));
    if (scenario.risk === "rapid-submit") await expect(result).rejects.toThrow(/saved rows: 2/);
    else await result;
  });
}

it("keeps normal and interruption cases separate and restores state on failure", async () => {
  const cases = flowCases("T4", ["leave", "restart", "reconnect"]);
  expect(cases.map(c => c.risk)).toEqual(["normal", "leave", "restart", "reconnect"]);
  for (const c of cases) {
    const events: string[] = [];
    await expect(c.run(new Proxy({}, { get: (_, key) => async () => {
      events.push(String(key));
      if (key === "verify") throw Error("invariant");
    }}))).rejects.toThrow("invariant");
    expect(events).toEqual({
      normal: ["submit", "release", "verify", "cleanup"],
      leave: ["submit", "pending", "leave", "release", "returnToFlow", "verify", "cleanup"],
      restart: ["submit", "pending", "stop", "release", "restart", "verify", "cleanup"],
      reconnect: ["offline", "submit", "queued", "online", "release", "verify", "cleanup"],
    }[c.risk]);
  }
});

it("rejects unknown and repeated risks", () => {
  for (const risks of [["normal"], ["typo"], ["leave", "leave"]]) {
    expect(() => flowCases("T5", risks)).toThrow();
  }
});

it("checks the complete driver before the first side effect", async () => {
  const [, leave] = flowCases("T6", ["leave"]);
  const events: string[] = [];
  await expect(leave.run({
    ...screen(true),
    submit() { events.push("submit"); },
    cleanup() { events.push("cleanup"); },
  })).rejects.toThrow("Missing step: leave");
  expect(events).toEqual(["cleanup"]);
});
