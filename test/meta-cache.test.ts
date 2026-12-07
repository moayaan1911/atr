import { test } from "node:test";
import assert from "node:assert/strict";

import {
  META_MAX_HELD,
  META_TTL_MS,
  clearMetaCache,
  holdMetaCache,
  metaCacheSize,
  readMetaCache,
} from "../lib/meta-cache.ts";

test("a held answer comes back exactly as it went in, and only for its own id", () => {
  clearMetaCache();

  holdMetaCache(1, { name: "Bitcoin", symbol: "BTC" });

  assert.deepEqual(readMetaCache(1), { name: "Bitcoin", symbol: "BTC" });
  assert.equal(readMetaCache(2), null);
});

test("an answer stops being served once the two hours have passed", () => {
  clearMetaCache();

  holdMetaCache(1, { name: "Bitcoin" });

  const realNow = performance.now.bind(performance);
  (performance as { now: () => number }).now = () => realNow() + META_TTL_MS - 1;
  assert.notEqual(readMetaCache(1), null);

  (performance as { now: () => number }).now = () => realNow() + META_TTL_MS;
  assert.equal(readMetaCache(1), null);

  delete (performance as { now?: () => number }).now;
  clearMetaCache();
});

test("the hold cannot grow past its ceiling, and drops the oldest first", () => {
  clearMetaCache();

  for (let id = 1; id <= META_MAX_HELD + 5; id += 1) holdMetaCache(id, { id });

  assert.equal(metaCacheSize(), META_MAX_HELD);
  assert.equal(readMetaCache(1), null);
  assert.deepEqual(readMetaCache(META_MAX_HELD + 5), { id: META_MAX_HELD + 5 });

  clearMetaCache();
  assert.equal(metaCacheSize(), 0);
});
