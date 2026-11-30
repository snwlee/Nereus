import { describe, it, expect } from "vitest";
import { runBudget } from "../../plugins/nereus/skills/montage/scripts/budget.mjs";

const mem = () => { let f: any = null; return { read: () => f, write: (j: any) => { f = j; }, peek: () => f }; };
const NOW = Date.parse("2026-09-24T10:00:00Z");

describe("budget CLI", () => {
  it("init 은 예산과 시작 잔액을 기록한다 (잔액은 사이트에서 자동으로 읽는다)", async () => {
    const s = mem();
    const out = await runBudget(["init", "--limit", "10"], { store: s, now: () => NOW, snapshot: async () => 'heading "Billing" text: "Balance $12.22"' });
    expect(s.peek().limitUsd).toBe(10);
    expect(s.peek().startBalance).toBeCloseTo(12.22);
    expect(s.peek().readings[0].source).toBe("auto");
    expect(out.code).toBe(0);
  });
  it("자동 조회가 실패하면 수동 입력을 요구하는 코드로 끝난다", async () => {
    const s = mem();
    s.write({ limitUsd: 10, startBalance: 12, readings: [], plan: null });
    const out = await runBudget(["balance"], { store: s, now: () => NOW, snapshot: async () => 'heading "Welcome to Higgsfield API" Log in' });
    expect(out.code).toBe(3);
    expect(out.text).toContain("--set");
  });
  it("Orca가 없거나 죽어도 수동 입력으로 넘어간다", async () => {
    const s = mem();
    s.write({ limitUsd: 10, startBalance: 12, readings: [], plan: null });
    const out = await runBudget(["balance"], { store: s, now: () => NOW, snapshot: async () => { throw new Error("snapshot: command not found"); } });
    expect(out.code).toBe(3);
  });
  it("balance --set 은 사용자가 알려준 값을 수동 출처로 기록한다", async () => {
    const s = mem();
    s.write({ limitUsd: 10, startBalance: 12, readings: [], plan: null });
    await runBudget(["balance", "--set", "9.5"], { store: s, now: () => NOW, snapshot: async () => "" });
    expect(s.peek().readings.at(-1)).toMatchObject({ usd: 9.5, source: "manual" });
  });
  it("plan 은 계획 비용을 기록하고, status 는 사용액·남은 예산을 보여준다", async () => {
    const s = mem();
    s.write({ limitUsd: 10, startBalance: 12, readings: [{ usd: 9.5, at: new Date(NOW).toISOString(), source: "manual" }], plan: null });
    await runBudget(["plan", "--usd", "3.4", "--note", "Kling 8컷"], { store: s, now: () => NOW, snapshot: async () => "" });
    expect(s.peek().plan).toMatchObject({ usd: 3.4, note: "Kling 8컷" });
    const st = await runBudget(["status"], { store: s, now: () => NOW, snapshot: async () => "" });
    expect(st.text).toContain("2.50");
    expect(st.text).toContain("7.50");
  });
  it("prices 는 사이트 가격표를 모델별로 뽑는다", async () => {
    const out = await runBudget(["prices"], { store: mem(), now: () => NOW, snapshot: async () => 'link "Kling 3.0, 10 modes" text: "up to 1080p from $0.084/s 50% OFF from $0.042/s"' });
    expect(out.text).toContain("Kling 3.0");
    expect(out.text).toContain("0.084");
  });
});

describe("Orca billing page", () => {
  const url = "https://open.higgsfield.ai/billing";
  async function lookup(snapshot: string, actualUrl = url) {
    const { orcaSnapshot } = await import("../../plugins/nereus/skills/montage/scripts/orca-snapshot.mjs");
    const commands: string[][] = [];
    const run = async (args: string[]) => {
      commands.push(args);
      return { url: actualUrl, snapshot, browserPageId: "new-tab" };
    };
    const store = mem();
    const result = await runBudget(["init", "--limit", "10"], {
      store, snapshot: () => orcaSnapshot(url, 1, { run, profile: "budget-profile", account: "owner@example.test" }),
    });
    expect(commands[0]).toEqual(["tab", "create", "--profile", "budget-profile", "--url", url]);
    expect(commands.slice(1).every(args => args[args.indexOf("--page") + 1] === "new-tab")).toBe(true);
    expect(commands.at(-1)).toEqual(["tab", "close", "--page", "new-tab"]);
    return { result, store };
  }

  it("reads the labelled account's balance", async () => {
    const { store } = await lookup('- button "Account: owner@example.test"\n- StaticText "Balance $8"');
    expect(store.peek().readings[0]).toMatchObject({ usd: 8, source: "auto" });
  });
  it.each([
    ['- button "Account: other@example.test"\n- StaticText "owner@example.test Balance $8"', url],
    ['- heading "Sign in"\n- StaticText "Balance $8"', url],
    ['- button "Account: owner@example.test"\n- StaticText "Balance $8"', url + "/login"],
  ])("keeps the manual path on an unverified page", async (snapshot, actualUrl) => {
    const { result, store } = await lookup(snapshot, actualUrl);
    expect(result.code).toBe(3);
    expect(result.text).toContain("init --limit 10 --balance");
    expect(store.peek().readings).toEqual([]);
  });
});

describe("Orca public pricing pagination", () => {
  const url = "https://open.higgsfield.ai/pricing";
  async function readPrices(secondUrl = url + "?page=2") {
    const { orcaSnapshot } = await import("../../plugins/nereus/skills/montage/scripts/orca-snapshot.mjs");
    const urls = [url, secondUrl, url + "?page=3"];
    const clicks: string[][] = [];
    let pageNumber = 1;
    const run = async (args: string[]) => {
      if (args[0] === "click") {
        clicks.push(args);
        pageNumber++;
      }
      return {
        url: urls[pageNumber - 1], browserPageId: "prices-tab",
        snapshot: `link "Model ${pageNumber}" text: "from $0.25/s"`,
        refs: { next: { role: "button", name: "Page " + (pageNumber + 1) } },
      };
    };
    const result = await runBudget(["prices"], {
      store: mem(), snapshot: () => orcaSnapshot(url, 3, { run, profile: "fixture" }),
    });
    return { result, clicks };
  }

  it("reads all three price lists and guards each click with its current URL", async () => {
    const { result, clicks } = await readPrices();
    expect(result.code).toBe(0);
    for (const n of [1, 2, 3]) expect(result.text).toContain("Model " + n);
    expect(clicks).toEqual([url, url + "?page=2"].map(expected =>
      ["click", "--page", "prices-tab", "--expect-url", expected, "--element", "@next"]));
  });

  it.each(["https://example.test/pricing?page=2", "https://open.higgsfield.ai/billing?page=2", url + "?page=4"])(
    "rejects an unexpected pagination target %s before another click", async actual => {
      const { result, clicks } = await readPrices(actual);
      expect(result.code).toBe(3);
      expect(clicks).toHaveLength(1);
    });
});
