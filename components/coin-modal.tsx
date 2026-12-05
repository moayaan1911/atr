"use client";

import { useEffect, useState } from "react";

import type { CapBasis, CoinRow } from "@/lib/types";
import { count, places, ratio, usdExact } from "@/lib/format";

type CapMeta = Record<
  CapBasis,
  { label: string; definition: string; fieldPath: string }
>;

interface CoinMeta {
  name?: string;
  logo?: string;
  description?: string;
  website?: string | null;
  twitter?: string | null;
  reddit?: string | null;
  tags?: string[];
  slug?: string;
  error?: string;
}

const ORDER: CapBasis[] = ["rankable", "minted", "fullyDiluted", "selfReported"];

/**
 * The coin modal. Numbers come from the response we already hold; the logo, the
 * description and the official links are fetched from the keyless CMC metadata
 * endpoint the moment the modal opens.
 */
export default function CoinModal({
  row,
  capMeta,
  onClose,
}: {
  row: CoinRow | null;
  capMeta: CapMeta;
  onClose: () => void;
}) {
  const [meta, setMeta] = useState<CoinMeta | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  const coinId = row?.id ?? null;

  useEffect(() => {
    if (coinId === null) return;
    const controller = new AbortController();
    setMeta(null);
    setStatus("loading");

    fetch(`/api/coin/${coinId}`, { signal: controller.signal })
      .then((response) => response.json())
      .then((payload: CoinMeta) => {
        setMeta(payload);
        setStatus(payload.error ? "error" : "ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });

    return () => controller.abort();
  }, [coinId]);

  useEffect(() => {
    if (coinId === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [coinId, onClose]);

  if (!row) return null;

  const slug =
    meta?.slug ??
    row.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  const logo =
    meta?.logo ??
    `https://s2.coinmarketcap.com/static/img/coins/64x64/${row.id}.png`;

  const links = [
    { label: "CoinMarketCap", href: `https://coinmarketcap.com/currencies/${slug}/` },
    meta?.website ? { label: "Website", href: meta.website } : null,
    meta?.twitter ? { label: "X", href: meta.twitter } : null,
    meta?.reddit ? { label: "Reddit", href: meta.reddit } : null,
  ].filter((entry): entry is { label: string; href: string } => entry !== null);

  const flags = [
    !row.hasReport ? "no report on record" : null,
    row.claimRatio !== null && row.claimRatio > 5
      ? "claim above five times displayed"
      : null,
    row.rankOutOfOrder ? "rank disagrees with the cap order" : null,
    row.anomalous ? "outside the 3.5 modified Z band" : null,
  ].filter((flag): flag is string => flag !== null);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 px-0 py-0 backdrop-blur-md sm:px-6 sm:py-10">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${row.symbol} evidence`}
        className="relative z-10 w-full max-w-[880px] border border-line bg-[#080d20]/95 shadow-[0_40px_120px_rgba(0,0,0,0.6)] sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5 sm:px-8">
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logo}
              alt=""
              aria-hidden="true"
              width={52}
              height={52}
              className="h-[52px] w-[52px] rounded-full ring-1 ring-line"
            />
            <div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-display text-[24px] font-semibold leading-none text-ink">
                  {meta?.name ?? row.name}
                </span>
                <span className="num text-[15px] text-ink-3">{row.symbol}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[13px] text-ink-3">
                <span className="num">rank {row.rank}</span>
                <span className="num">
                  {row.positions.rankable} to {row.positions.selfReported}
                </span>
                <span className="num">
                  {places(row.placesMoved)} places
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-line px-3 py-1.5 text-[13px] text-ink-2 transition-colors hover:border-line-strong hover:text-ink"
          >
            Close
          </button>
        </div>

        <div className="px-6 py-6 sm:px-8">
          <h3 className="font-display text-[13px] uppercase tracking-[0.16em] text-ink-3">
            The four caps
          </h3>
          <div className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {ORDER.map((basis) => {
              const value = row.caps[basis];
              return (
                <div key={basis} className="border-t border-line pt-2.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[13.5px] text-ink-3">
                      {capMeta[basis].label}
                    </span>
                    <span className="num text-[14.5px] text-ink">
                      {value === null ? "not in this basis" : usdExact(value)}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-3">
                    {capMeta[basis].fieldPath}
                  </p>
                </div>
              );
            })}
          </div>

          <h3 className="mt-8 font-display text-[13px] uppercase tracking-[0.16em] text-ink-3">
            What the claim is worth
          </h3>
          <dl className="mt-3 grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
            {[
              { label: "Claim ratio", value: ratio(row.claimRatio) },
              { label: "Places moved", value: places(row.placesMoved) },
              { label: "Unbacked display", value: usdExact(row.unbackedUsd) },
              { label: "Claim inflation", value: usdExact(row.claimInflationUsd) },
              {
                label: "Modified Z",
                value: row.modifiedZ === null ? "not scored" : row.modifiedZ.toFixed(2),
              },
              {
                label: "Turnover",
                value: `${(row.turnover24h * 100).toFixed(2)} percent`,
              },
              { label: "Market pairs", value: count(row.marketPairs) },
              {
                label: "Roundness",
                value: row.roundness === null ? "not scored" : row.roundness.toFixed(3),
              },
            ].map((item) => (
              <div key={item.label}>
                <dt className="label">{item.label}</dt>
                <dd className="num mt-1 text-[14px] text-ink">{item.value}</dd>
              </div>
            ))}
          </dl>

          {flags.length > 0 ? (
            <div className="mt-6 flex flex-wrap gap-2">
              {flags.map((flag) => (
                <span
                  key={flag}
                  className="rounded-full border border-line px-2.5 py-1 text-[11.5px] uppercase tracking-[0.08em] text-ink-2"
                >
                  {flag}
                </span>
              ))}
            </div>
          ) : null}

          <h3 className="mt-8 font-display text-[13px] uppercase tracking-[0.16em] text-ink-3">
            From CoinMarketCap
          </h3>
          <div className="mt-3 border-t border-line pt-3">
            {status === "loading" ? (
              <p className="text-[14px] text-ink-3">loading metadata</p>
            ) : status === "error" ? (
              <p className="text-[14px] text-ink-3">
                metadata unavailable right now, the numbers above come from the
                listing response
              </p>
            ) : (
              <>
                <p className="max-w-[80ch] text-[14px] leading-relaxed text-ink-2">
                  {meta?.description
                    ? `${meta.description.slice(0, 420)}${
                        (meta.description.length ?? 0) > 420 ? "..." : ""
                      }`
                    : "no description published"}
                </p>
                {meta?.tags && meta.tags.length > 0 ? (
                  <p className="mt-3 text-[12.5px] text-ink-3">
                    {meta.tags.join(" · ")}
                  </p>
                ) : null}
              </>
            )}

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
              {links.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-[13.5px] text-accent-2 underline decoration-line underline-offset-4 hover:text-ink"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </div>

          <details className="mt-6 border-t border-line pt-3">
            <summary className="cursor-pointer text-[13px] text-ink-3">
              raw response slice
            </summary>
            <pre className="num mt-2 max-h-[220px] overflow-auto text-[11.5px] leading-relaxed text-ink-2">
              {JSON.stringify(
                {
                  id: row.id,
                  symbol: row.symbol,
                  cmc_rank: row.rank,
                  market_cap: row.caps.rankable,
                  minted_market_cap: row.caps.minted,
                  fully_diluted_market_cap: row.caps.fullyDiluted,
                  self_reported_market_cap: row.caps.selfReported,
                  positions: row.positions,
                  claim_ratio: row.claimRatio,
                  rank_places_moved: row.placesMoved,
                },
                null,
                2
              )}
            </pre>
          </details>
        </div>
      </div>
    </div>
  );
}