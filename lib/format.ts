/**
 * Number formatting for the report, in one place so a figure reads the same in
 * the headline band, the table and the drawer.
 */

/** Compact USD, three significant shapes for market caps. */
export function usd(value: number): string {
  if (!Number.isFinite(value)) return "n/a";
  const abs = Math.abs(value);
  if (abs >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `$${(value / 1e3).toFixed(1)}K`;
  return `$${value.toFixed(2)}`;
}

/** Exact USD with separators, for the drawer. */
export function usdExact(value: number): string {
  if (!Number.isFinite(value)) return "n/a";
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

/** Integer with separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Reported divided by displayed, kept readable from 0.001x to 1e12x. */
export function ratio(value: number | null): string {
  if (value === null) return "no report";
  if (value >= 1e5) return `${value.toExponential(1)}x`;
  if (value >= 1000) return `${Math.round(value).toLocaleString("en-US")}x`;
  if (value >= 10) return `${value.toFixed(1)}x`;
  if (value >= 1) return `${value.toFixed(2)}x`;
  return `${value.toFixed(3)}x`;
}

/** Signed places, so a climb is never mistaken for a fall. */
export function places(value: number): string {
  if (value === 0) return "0";
  return `${value > 0 ? "+" : ""}${value.toLocaleString("en-US")}`;
}

/** Percentage with two decimals, for breach sizes. */
export function percent(value: number): string {
  if (!Number.isFinite(value)) return "n/a";
  if (value >= 1e6) return `${value.toExponential(1)} percent`;
  return `${value.toFixed(2)} percent`;
}

/** Response timestamp, trimmed to the second. */
export function stamp(iso: string): string {
  if (!iso) return "unknown";
  const at = iso.indexOf(".");
  const base = at === -1 ? iso : iso.slice(0, at);
  return `${base.replace("T", " ")}Z`;
}