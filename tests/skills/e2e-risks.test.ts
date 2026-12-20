import { expect, it } from "vitest";
import { flowCases } from "../../plugins/nereus/skills/e2e/scripts/flow-cases.mjs";

type Fault = "unlocked" | "cancel-on-leave" | "replay-with-new-id" | "discard-offline";

function screen(fault?: Fault) {
  // The server and durable outbox survive a client restart. Only release commits requests.
  const rows = new Map<number, string>();
  const requests: [number, string][] = [];
  const outbox = new Map<number, string>();
  let nextId = 0;
  let connected = true;
  let running = true;
  let view: string[] | undefined = [];

  function release() {
    for (const [id, draft] of requests.splice(0)) {
      rows.set(id, draft);
      if (running) outbox.delete(id); // A stopped client misses the acknowledgement.
    }
    if (view) view = [...rows.values()];
  }

  return {
    submit() {
      if (outbox.size && fault !== "unlocked") return;
      const id = ++nextId;
      outbox.set(id, "draft");
      if (connected) requests.push([id, "draft"]);
    },
    pending() {
      expect(requests).toHaveLength(1);
      expect(rows.size).toBe(0);
    },
    leave() {
      view = undefined;
      if (fault === "cancel-on-leave") requests.length = 0;
    },
    returnToFlow() { view = [...rows.values()]; },
    stop() { running = false; view = undefined; },
    restart() {
      running = true;
      view = [];
      for (const [id, draft] of [...outbox]) {
        const retry = fault === "replay-with-new-id" ? ++nextId : id;
        outbox.delete(id);
        outbox.set(retry, draft);
        requests.push([retry, draft]);
      }
      release();
    },
    offline() { connected = false; },
    queued() {
      expect([...outbox.values()]).toEqual(["draft"]);
      expect(requests).toHaveLength(0);
    },
    online() {
      connected = true;
      if (fault === "discard-offline") outbox.clear();
      requests.push(...outbox);
    },
    release,
    verify() {
      expect([...rows.values()], `saved rows: ${rows.size}`).toEqual(["draft"]);
      expect(view).toEqual(["draft"]);
      expect(outbox.size).toBe(0);
      expect(requests).toHaveLength(0);
      expect(connected && running).toBe(true);
    },
    cleanup() { requests.length = 0; outbox.clear(); rows.clear(); },
  };
}

for (const scenario of flowCases("T3", ["rapid-submit"])) {
  it(scenario.name + " fixed", async () => {
    await scenario.run(screen());
  });
  it(scenario.name + " buggy", async () => {
    const result = scenario.run(screen("unlocked"));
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
    ...screen(),
    leave: undefined,
    submit() { events.push("submit"); },
    cleanup() { events.push("cleanup"); },
  })).rejects.toThrow("Missing step: leave");
  expect(events).toEqual(["cleanup"]);
});

for (const [risk, fault, count] of [
  ["leave", "cancel-on-leave", 0],
  ["restart", "replay-with-new-id", 2],
  ["reconnect", "discard-offline", 0],
] as const) {
  const [normal, interrupted] = flowCases("T7", [risk]);
  it(interrupted.name + " restores one saved draft", async () => {
    await interrupted.run(screen());
  });
  it(interrupted.name + " detects " + fault, async () => {
    await normal.run(screen(fault));
    await expect(interrupted.run(screen(fault))).rejects.toThrow(`saved rows: ${count}`);
  });
}
