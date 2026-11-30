// Read only the provider's billing page or the named pages of its public price list.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { parseBalance, parsePrices } from "../../../hooks/scripts/lib/budget.mjs";

const execute = promisify(execFile);

async function orca(args) {
  const cli = process.env.ORCA_CLI_COMMAND || (process.env.ORCA_DEV_REPO_ROOT ? "orca-dev"
    : process.platform === "linux" && !process.env.ORCA_TERMINAL_HANDLE ? "orca-ide" : "orca");
  const { stdout } = await execute(cli, [...args, "--environment", "local", "--json"], {
    timeout: 25000, maxBuffer: 8 << 20,
  });
  const reply = JSON.parse(stdout);
  if (!reply.ok) throw new Error("Orca command failed");
  return reply.result;
}

function accountMatches(snapshot, account) {
  // Require a labelled account identifier. An address in arbitrary page text is insufficient.
  const labels = [...snapshot.matchAll(/(?:StaticText|button|link|heading) "([^"]+)"/g)]
    .map(match => match[1].trim().toLowerCase());
  const accounts = labels.flatMap(label => {
    const match = /^(?:account: |signed in as )(.+)$/.exec(label);
    return match ? [match[1]] : [];
  });
  return accounts.length > 0 && accounts.every(id => id === account);
}

export async function orcaSnapshot(url, pages, {
  profile = process.env.NEREUS_ORCA_PROFILE, account = process.env.NEREUS_HIGGSFIELD_ACCOUNT,
  run = orca,
} = {}) {
  const billing = pages === 1;
  if (!profile?.trim() || (billing && !account?.trim())) throw new Error("Missing profile or account");
  const { browserPageId: page } = await run(["tab", "create", "--profile", profile, "--url", url]);
  if (!page) throw new Error("Missing page ID");
  const content = [];
  try {
    await run(["wait", "--page", page, "--load", "load"]);
    let previousPrices;
    for (let n = 1; n <= pages; n++) {
      let result;
      for (let attempt = 0; attempt < 10; attempt++) {
        result = await run(["snapshot", "--page", page]);
        const pricePage = n > 1 && result.url === `${url}?page=${n}`;
        if (result.browserPageId !== page || (result.url !== url && !pricePage)) throw new Error("Unexpected page");
        if (billing) {
          if (/(?:link|button|heading) "(?:log in|sign in)"/i.test(result.snapshot))
            throw new Error("Sign-in required");
          if (accountMatches(result.snapshot, account.trim().toLowerCase()) && parseBalance(result.snapshot) !== null)
            return result.snapshot;
        } else {
          const prices = parsePrices(result.snapshot);
          const signature = JSON.stringify(prices);
          if (Object.keys(prices).length && signature !== previousPrices) {
            previousPrices = signature;
            break;
          }
        }
        if (attempt === 9) throw new Error("Provider data unavailable");
        await delay(300);
      }
      content.push(result.snapshot);
      if (n === pages) break;
      const next = Object.entries(result.refs).find(([, ref]) => ref.role === "button" && ref.name === "Page " + (n + 1));
      if (!next) break;
      await run(["click", "--page", page, "--expect-url", result.url, "--element", "@" + next[0]]);
    }
    return content.join("\n");
  } finally {
    await run(["tab", "close", "--page", page]);
  }
}
