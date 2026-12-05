/**
 * Captures a real CoinMarketCap response and the key's plan details.
 *
 * Reads CMC_API_KEY from .env.local, calls the Key Info endpoint (no credit cost)
 * and the Listings Latest endpoint, then writes the raw response to
 * fixtures/listings-<limit>.json. The key is never printed.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

/**
 * Reads a single key from .env.local without loading any dependency.
 * @param name Environment variable name.
 * @returns The value, or throws when the file or the key is missing.
 */
function readEnvLocal(name) {
  const path = join(root, ".env.local");
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new Error(`Cannot read ${path}. Create it with ${name}=your-key`);
  }
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    if (trimmed.slice(0, eq).trim() === name) {
      return trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    }
  }
  throw new Error(`${name} not found in .env.local`);
}

const KEY = readEnvLocal("CMC_API_KEY");
const LIMIT = Number(process.argv[2] ?? 500);
const BASE = "https://pro-api.coinmarketcap.com";

/**
 * Calls a CMC endpoint with the key in the documented header.
 * @param path Endpoint path, for example /v1/key/info.
 * @returns Parsed JSON body.
 */
async function call(path) {
  const res = await fetch(BASE + path, {
    headers: { "X-CMC_PRO_API_KEY": KEY, Accept: "application/json" },
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(
      `${path} failed with HTTP ${res.status}: ${JSON.stringify(body).slice(0, 400)}`
    );
  }
  return { body, headers: res.headers };
}

console.log(`key loaded from .env.local (length ${KEY.length})`);

const keyInfo = await call("/v1/key/info");
const plan = keyInfo.body.data?.plan ?? {};
console.log("--- key info ---");
console.log("plan:", plan.plan_name ?? plan.name ?? JSON.stringify(plan).slice(0, 200));
console.log("credits monthly limit:", plan.credit_limit_monthly ?? "n/a");
console.log(
  "credits used this month:",
  plan.usage_monthly ?? plan.credit_limit_monthly_remaining ?? "n/a"
);
console.log("rate limit (min):", plan.rate_limit_minute ?? "n/a");
console.log(
  "rate limit headers:",
  keyInfo.headers.get("x-ratelimit-limit-minute") ?? "n/a"
);

const listings = await call(
  `/v1/cryptocurrency/listings/latest?start=1&limit=${LIMIT}&sort=market_cap&sort_dir=desc&cryptocurrency_type=all`
);
const data = listings.body.data ?? [];
console.log("--- listings latest ---");
console.log("coins returned:", data.length);
console.log("credit count:", listings.body.status?.credit_count);
console.log("total count:", listings.body.status?.total_count);

const first = data[0] ?? {};
console.log("top level keys:", Object.keys(first).join(", "));
console.log("quote keys:", Object.keys(first.quote?.USD ?? {}).join(", "));

const outDir = join(root, "fixtures");
mkdirSync(outDir, { recursive: true });
const outFile = join(outDir, `listings-${LIMIT}.json`);
writeFileSync(outFile, JSON.stringify(listings.body, null, 2));
console.log("wrote", outFile);
