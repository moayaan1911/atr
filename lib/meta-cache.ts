/**
 * A two hour hold for coin metadata, held in the server process.
 *
 * The fetch used to carry `next: { revalidate: 7200 }`, which is the caching
 * model that applied before Cache Components. Under `cacheComponents` fetching is
 * opt in, so that option is not a guarantee, and a coin opened twice by two
 * readers could have cost two credits. This is the explicit version: the same
 * shape as the scan hold, with its own expiry and its own ceiling.
 */

/** How long an answer stays good for. Metadata barely moves. */
export const META_TTL_MS = 120 * 60 * 1000;

/** Ceiling on held ids, so walking the id space cannot grow the map without end. */
export const META_MAX_HELD = 400;

/** One stored answer and the moment it was stored. */
type Held = { at: number; payload: Record<string, unknown> };

const held = new Map<number, Held>();

/**
 * Reads a held answer if it is still good.
 * @param id Coin id.
 * @returns The stored payload, or null when nothing good is held.
 */
export function readMetaCache(id: number): Record<string, unknown> | null {
  const entry = held.get(id);

  if (entry === undefined) return null;

  if (performance.now() - entry.at >= META_TTL_MS) {
    held.delete(id);
    return null;
  }

  return entry.payload;
}

/**
 * Stores one answer and trims the oldest entry once the ceiling is passed.
 * @param id Coin id.
 * @param payload Fields to hold.
 */
export function holdMetaCache(id: number, payload: Record<string, unknown>): void {
  held.delete(id);
  held.set(id, { at: performance.now(), payload });

  while (held.size > META_MAX_HELD) {
    const oldest = held.keys().next().value;
    if (oldest === undefined) break;
    held.delete(oldest);
  }
}

/** Empties the hold. Used by the tests. */
export function clearMetaCache(): void {
  held.clear();
}

/** How many ids are held. Used by the tests. */
export function metaCacheSize(): number {
  return held.size;
}
