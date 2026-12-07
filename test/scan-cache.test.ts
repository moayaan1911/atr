import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { CACHE_TTL_MS, scanLive } from "../lib/scan-live.ts";

const fixture = readFileSync("fixtures/listings-500.json", "utf8");

let calls = 0;
let mode: "ok" | "unauthorized" = "ok";

globalThis.fetch = (async () => {
  calls += 1;
  return mode === "ok"
    ? new Response(fixture, { status: 200, headers: { "content-type": "application/json" } })
    : new Response(JSON.stringify({ status: { error_code: 1001, error_message: "This API Key is invalid." } }), {
        status: 401,
        headers: { "content-type": "application/json" },
      });
}) as typeof fetch;

process.env.CMC_API_KEY = "stubbed";

test("a fresh scan calls upstream and is not marked held", async () => {
  calls = 0;
  const first = await scanLive(500, 1, true);
  assert.ok(first.ok);
  assert.equal(calls, 1);
  assert.equal(first.ok && first.report.evidence.cached, false);
  assert.equal(first.ok && first.report.evidence.ageMs, 0);
});

test("a second request inside the window is served from the hold", async () => {
  calls = 0;
  await scanLive(500, 1, true);
  const second = await scanLive(500, 1);
  assert.ok(second.ok);
  assert.equal(calls, 1, "no second upstream call");
  assert.equal(second.ok && second.report.evidence.cached, true);
  assert.ok(second.ok && second.report.evidence.ageMs >= 0);
  assert.equal(second.ok && second.report.evidence.cacheTtlMs, CACHE_TTL_MS);
  assert.equal(second.ok && second.report.evidence.credits, 2);
});

test("refresh ignores the hold and scans again", async () => {
  calls = 0;
  await scanLive(500, 1);
  const forced = await scanLive(500, 1, true);
  assert.ok(forced.ok);
  assert.equal(calls, 1);
  assert.equal(forced.ok && forced.report.evidence.cached, false);
});

test("the hold expires after the window", async () => {
  calls = 0;
  await scanLive(500, 1);
  // The hold is timed on the monotonic clock, so the clock it has to be moved is
  // that one. The own property is removed afterwards rather than reassigned, so
  // the native method is back on the prototype for every later test.
  const realNow = performance.now.bind(performance);
  (performance as { now: () => number }).now = () => realNow() + CACHE_TTL_MS + 1_000;
  const after = await scanLive(500, 1);
  delete (performance as { now?: () => number }).now;
  assert.ok(after.ok);
  assert.equal(calls, 1, "one upstream call after the window closed");
  assert.equal(after.ok && after.report.evidence.cached, false);
});

test("each page is held separately", async () => {
  calls = 0;
  await scanLive(499, 1);
  await scanLive(101, 1);
  assert.equal(calls, 2, "a different page size is a different key");
  const same = await scanLive(499, 1);
  assert.equal(calls, 2, "the held page is reused");
  assert.equal(same.ok && same.report.evidence.cached, true);
});

test("two racing refreshes on one page share a single upstream call", async () => {
  calls = 0;
  const immediate = globalThis.fetch;
  globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
    await new Promise((resolve) => setTimeout(resolve, 25));
    return immediate(...args);
  }) as typeof fetch;

  const [left, right] = await Promise.all([
    scanLive(400, 1, true),
    scanLive(400, 1, true),
  ]);
  globalThis.fetch = immediate;

  assert.ok(left.ok && right.ok);
  assert.equal(calls, 1, "one paid call for two racing refreshes");
});

test("a failure is never held", async () => {
  calls = 0;
  mode = "unauthorized";
  const first = await scanLive(250, 1, true);
  const second = await scanLive(250, 1);
  mode = "ok";
  assert.equal(first.ok, false);
  assert.equal(second.ok, false);
  assert.equal(first.ok === false && first.failure.kind, "rejected_key");
  assert.equal(first.ok === false && first.failure.status, 401);
  assert.equal(calls, 2, "the refused call was not stored");
});
