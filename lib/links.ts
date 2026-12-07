/**
 * Every external link this tool uses, in one place.
 *
 * CoinMarketCap is the only upstream: the paid listings endpoint the audit
 * reads, the keyless public endpoint the coin modal reads, the static logo
 * host that costs no credits, and the public coin page a reader can open for
 * themselves. Nothing else in the app should spell a URL out by hand.
 */

/** The repository, so the source is one click from every page. */
export const GITHUB_REPO = "https://github.com/moayaan1911/atr";

/** The person who wrote it, which the navigation calls Dev. */
export const AUTHOR_SITE = "https://moayaan.com";

/** The endpoint this tool audits, exactly as the reference names it. */
export const CMC_LISTINGS =
  "https://pro-api.coinmarketcap.com/v1/cryptocurrency/listings/latest";

/**
 * Coin metadata: logo, description, official links and tags.
 *
 * This is the keyed path rather than the `/public-api` one. The anonymous path
 * answers with no key at all, but it carries its own allowance and stops with
 * error 1022 after a handful of calls from one address, which left most of a
 * table with no metadata. One credit per call, held for two hours by the cache.
 */
export const CMC_INFO =
  "https://pro-api.coinmarketcap.com/v1/cryptocurrency/info";

/** Static 64x64 logo host. No API call, no credits, no key. */
export const CMC_LOGO_BASE =
  "https://s2.coinmarketcap.com/static/img/coins/64x64";

/** Public coin page, keyed by slug. */
export const CMC_COIN_PAGE_BASE = "https://coinmarketcap.com/currencies";

/** Logo URL for a coin id, straight from the static host. */
export function cmcLogo(id: number | string): string {
  return `${CMC_LOGO_BASE}/${id}.png`;
}

/** Public CMC page for a coin slug, trailing slash included. */
export function cmcCoinPage(slug: string): string {
  return `${CMC_COIN_PAGE_BASE}/${slug}/`;
}

/** Host that serves every coin logo, read from the base above rather than repeated. */
const CMC_LOGO_HOST = new URL(CMC_LOGO_BASE).hostname;

/**
 * Reads a link that arrived from somewhere else and keeps it only if it is a
 * plain web address.
 *
 * These values come from a project's own record, so the app is not the author of
 * them. React already blocks a `javascript:` href, and this is the layer that does
 * not depend on the framework doing that, or on a future framework version
 * keeping the check: only `http` and `https` survive, a URL carrying credentials
 * in front of the host is dropped so a link cannot dress a stranger up as
 * CoinMarketCap, and everything else becomes null and is simply not drawn.
 * @param value Candidate URL.
 * @returns The URL when it is safe to render, or null.
 */
export function safeExternalUrl(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;

  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username.length > 0 || url.password.length > 0) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Reads a logo URL and keeps it only when it points at the host this tool already
 * trusts for images.
 *
 * Without this, a listing could point its logo at any host and collect the address
 * and referrer of every visitor who opens that coin. Anything unexpected falls
 * back to the static host, which costs nothing and always exists.
 * @param value Candidate logo URL.
 * @param id Coin id, used for the fallback.
 * @returns A logo URL that is safe to load.
 */
export function safeLogoUrl(value: string | null | undefined, id: number | string): string {
  if (value !== null && value !== undefined) {
    try {
      const url = new URL(value.trim());
      const clean = url.username.length === 0 && url.password.length === 0;
      if (url.protocol === "https:" && url.hostname === CMC_LOGO_HOST && clean) {
        return url.toString();
      }
    } catch {
      // Falls through to the static host below.
    }
  }

  return cmcLogo(id);
}