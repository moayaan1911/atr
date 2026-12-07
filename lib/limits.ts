/**
 * The ceilings that stop one caller from spending the whole month of the plan.
 *
 * Three limits, all kept in the process:
 *
 * 1. A credit weighted bucket per caller on the scan. A request is charged the
 *    credits its upstream call will spend, so a large page costs more than a
 *    small one and an answer served from the hold costs nothing at all.
 * 2. A plain request bucket per caller on the metadata route, which spends no
 *    credits but does reach upstream and does fill the framework's data cache.
 * 3. A fixed number of scans allowed on the wire at once, so one caller cannot
 *    open a hundred sockets by asking for a hundred different pages.
 *
 * All of it lives per server instance, the same trade the scan hold already
 * makes. That is enough to stop one address from looping a paid endpoint. It is
 * not a substitute for authentication once many addresses are involved, and this
 * module does not pretend to be one.
 */

/** Credits one caller may spend at once, before the bucket has to refill. */
export const CLIENT_CREDIT_CAPACITY = 60;

/** Time it takes a caller to win back one credit, which is one fresh top 500 scan a minute. */
export const CLIENT_REFILL_MS = 60_000;

/**
 * Metadata allowance one caller holds at once, counted in credits because each
 * call now spends one. Generous on purpose: opening every coin in the top 500 in
 * one sitting still fits inside it.
 */
export const META_CALL_CAPACITY = 240;

/** Time it takes a caller to win back one metadata call, which is one credit. */
export const META_REFILL_MS = 5_000;

/** Scans allowed on the wire at the same time, across every caller. */
export const MAX_CONCURRENT_SCANS = 4;

/** Callers the bucket store remembers before the oldest one is dropped. */
export const MAX_TRACKED_CALLERS = 2_000;

/** The key used when a request carries nothing that identifies its caller. */
export const UNIDENTIFIED_CALLER = "unidentified";

/** One caller's bucket: allowance left, and the clock reading it was counted at. */
interface Bucket {
  allowance: number;
  updatedAt: number;
}

/**
 * Buckets by caller key, both families in one bounded store, because a map that
 * grows with whatever arrives is the same mistake the scan hold used to make.
 */
const buckets = new Map<string, Bucket>();

/** Scans currently on the wire. */
let onTheWire = 0;

/** Drops the oldest caller once the store is full, so the store stays small. */
function trimBuckets(): void {
  while (buckets.size > MAX_TRACKED_CALLERS) {
    const oldest = buckets.keys().next();
    if (oldest.done === true) break;
    buckets.delete(oldest.value);
  }
}

/**
 * The key a request is counted under.
 *
 * Vercel sets these headers itself and overwrites anything a client sends, so on
 * the deployment host the value is the real address. Anywhere else the header is
 * only as trustworthy as the proxy in front of it, which is why a request with
 * nothing usable is counted under one shared key rather than an address taken
 * from a string an attacker controls.
 * @param headers Incoming request headers.
 * @returns A key for the caller.
 */
export function callerKey(headers: Headers): string {
  const forwarded =
    headers.get("x-vercel-forwarded-for") ??
    headers.get("x-forwarded-for") ??
    headers.get("x-real-ip");
  const first = forwarded?.split(",")[0]?.trim();
  if (first === undefined || first.length === 0) return UNIDENTIFIED_CALLER;
  return first;
}

/**
 * Reads a bucket as it stands at this moment, refilled by elapsed time.
 * @param key Bucket key.
 * @param now Clock reading for this call.
 * @param capacity Most the bucket can hold.
 * @param refillMs Time it takes to win back one unit.
 * @returns Allowance available, already capped at the capacity.
 */
function allowanceAt(key: string, now: number, capacity: number, refillMs: number): number {
  const bucket = buckets.get(key);
  if (bucket === undefined) return capacity;
  const elapsed = Math.max(0, now - bucket.updatedAt);
  return Math.min(capacity, bucket.allowance + elapsed / refillMs);
}

/**
 * Spends part of a bucket, refilling it first from elapsed time.
 * @param key Bucket key.
 * @param cost Units this call costs.
 * @param capacity Most the bucket can hold.
 * @param refillMs Time it takes to win back one unit.
 * @returns True when the caller had enough and the cost was taken.
 */
function spend(key: string, cost: number, capacity: number, refillMs: number): boolean {
  const now = performance.now();
  const allowance = allowanceAt(key, now, capacity, refillMs);
  buckets.set(key, {
    allowance: allowance < cost ? allowance : allowance - cost,
    updatedAt: now,
  });
  trimBuckets();
  return allowance >= cost;
}

/**
 * Hands units back, used when the work did not happen after all. Without this a
 * minute of upstream trouble would empty the bucket of every caller who asked
 * during it.
 * @param key Bucket key.
 * @param cost Units to return.
 * @param capacity Most the bucket can hold.
 * @param refillMs Time it takes to win back one unit.
 */
function giveBack(key: string, cost: number, capacity: number, refillMs: number): void {
  const now = performance.now();
  const allowance = allowanceAt(key, now, capacity, refillMs);
  buckets.set(key, { allowance: Math.min(capacity, allowance + cost), updatedAt: now });
  trimBuckets();
}

/**
 * Units a bucket holds right now, for the message that refuses a caller.
 * @param key Bucket key.
 * @param capacity Most the bucket can hold.
 * @param refillMs Time it takes to win back one unit.
 * @returns Whole units available.
 */
function left(key: string, capacity: number, refillMs: number): number {
  return Math.floor(allowanceAt(key, performance.now(), capacity, refillMs));
}

/**
 * Charges a caller for the credits a scan is about to spend.
 * @param caller Key from `callerKey`.
 * @param cost Credits the upstream call will cost.
 * @returns True when the caller may proceed.
 */
export function takeCredits(caller: string, cost: number): boolean {
  return spend(`scan:${caller}`, cost, CLIENT_CREDIT_CAPACITY, CLIENT_REFILL_MS);
}

/**
 * Returns credits a scan did not spend, because it produced no report.
 * @param caller Key from `callerKey`.
 * @param cost Credits to return.
 */
export function giveBackCredits(caller: string, cost: number): void {
  giveBack(`scan:${caller}`, cost, CLIENT_CREDIT_CAPACITY, CLIENT_REFILL_MS);
}

/**
 * Credits a caller has available right now.
 * @param caller Key from `callerKey`.
 * @returns Whole credits available.
 */
export function creditsLeft(caller: string): number {
  return left(`scan:${caller}`, CLIENT_CREDIT_CAPACITY, CLIENT_REFILL_MS);
}

/**
 * Takes one metadata call from a caller's bucket.
 * @param caller Key from `callerKey`.
 * @returns True when the caller may proceed.
 */
export function takeMetaCall(caller: string): boolean {
  return spend(`meta:${caller}`, 1, META_CALL_CAPACITY, META_REFILL_MS);
}

/**
 * Returns a metadata call that produced nothing, because a failed call spends no
 * credits upstream.
 * @param caller Key from `callerKey`.
 */
export function giveBackMetaCall(caller: string): void {
  giveBack(`meta:${caller}`, 1, META_CALL_CAPACITY, META_REFILL_MS);
}

/**
 * Metadata calls a caller has available right now.
 * @param caller Key from `callerKey`.
 * @returns Whole calls available.
 */
export function metaCallsLeft(caller: string): number {
  return left(`meta:${caller}`, META_CALL_CAPACITY, META_REFILL_MS);
}

/**
 * Takes one of the scan slots.
 * @returns A function that gives the slot back, or null when every slot is taken.
 */
export function takeScanSlot(): (() => void) | null {
  if (onTheWire >= MAX_CONCURRENT_SCANS) return null;
  onTheWire += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    onTheWire -= 1;
  };
}

/**
 * Scans currently on the wire, for tests and for the refusal message.
 * @returns How many slots are in use.
 */
export function scansOnTheWire(): number {
  return onTheWire;
}