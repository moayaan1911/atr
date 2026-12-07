"use client";

import { useEffect, useRef, useState } from "react";

import type { CapBasis, CoinRow } from "@/lib/types";
import { count, places, ratio, usd } from "@/lib/format";
import { cmcCoinPage, safeExternalUrl, safeLogoUrl } from "@/lib/links";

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

/** One derived finding, phrased for a reader rather than for a query. */
interface Finding {
  text: string;
  tone: string;
}

/**
 * The coin modal. Every figure comes from the response we already hold, cut to
 * millions and billions so a glance is enough, and the logo, the description
 * and the links arrive from the keyless metadata endpoint when the modal opens.
 *
 * The panel carries itself on type and space. Nothing in here is underlined by a
 * rule, and the read on the coin is set in the display face so it reads as the
 * conclusion rather than as a footnote.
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
  const panelRef = useRef<HTMLDivElement | null>(null);

  const coinId = row?.id ?? null;

  // The reset happens during render rather than at the top of the effect below.
  // An effect that sets state on every run is a cascade, and the coin that is
  // about to be shown is already known before the fetch starts.
  const [shownId, setShownId] = useState<number | null>(null);

  if (shownId !== coinId) {
    setShownId(coinId);
    setMeta(null);
    setStatus("loading");
  }

  useEffect(() => {
    if (coinId === null) return;
    const controller = new AbortController();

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

    // This panel is a custom dialog rather than a native one, so it owns the
    // keyboard: focus moves in when it opens, Tab cycles inside it, and focus
    // goes back to whatever held it before on close. A native dialog would do
    // this itself, and swapping to one would change how the overlay and its
    // backdrop render, which is not a change to make blind.
    const panel = panelRef.current;
    const heldBefore = document.activeElement as HTMLElement | null;
    panel?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab" || panel === null) return;

      const inside = panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
      );
      if (inside.length === 0) return;

      const first = inside[0];
      const last = inside[inside.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      heldBefore?.focus?.();
    };
  }, [coinId, onClose]);

  if (!row) return null;

  const slug =
    meta?.slug ??
    row.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  const logo = safeLogoUrl(meta?.logo, row.id);

  // The three project links are read from someone else's record, so each one is
  // checked and dropped when it is not a plain web address.
  const links = [
    { label: "CoinMarketCap", href: cmcCoinPage(slug) },
    ...([
      { label: "Website", href: safeExternalUrl(meta?.website) },
      { label: "X", href: safeExternalUrl(meta?.twitter) },
      { label: "Reddit", href: safeExternalUrl(meta?.reddit) },
    ].filter((entry): entry is { label: string; href: string } => entry.href !== null)),
  ];

  const findings: Finding[] = [
    row.rankOutOfOrder
      ? { text: "The rank disagrees with the cap order", tone: "text-rose" }
      : null,
    row.claimRatio !== null && row.claimRatio > 5
      ? { text: "The claim runs above five times the displayed cap", tone: "text-rose" }
      : null,
    row.claimRatio !== null && row.claimRatio < 0.2
      ? { text: "The claim sits far below the displayed cap", tone: "text-accent-2" }
      : null,
    row.anomalous
      ? { text: "Outside the 3.5 modified Z band", tone: "text-amber" }
      : null,
    row.residualAnomalous
      ? { text: "Off the market's rank size curve", tone: "text-amber" }
      : null,
  ].filter((entry): entry is Finding => entry !== null);

  const metrics = [
    { label: "Claim ratio", value: ratio(row.claimRatio) },
    { label: "Places moved", value: places(row.placesMoved) },
    { label: "Unbacked display", value: usd(row.unbackedUsd) },
    { label: "Claim inflation", value: usd(row.claimInflationUsd) },
    {
      label: "Modified Z",
      value: row.modifiedZ === null ? "not scored" : row.modifiedZ.toFixed(2),
    },
    { label: "Turnover", value: `${(row.turnover24h * 100).toFixed(2)} percent` },
    { label: "Market pairs", value: count(row.marketPairs) },
    {
      label: "Roundness",
      value: row.roundness === null ? "not scored" : row.roundness.toFixed(3),
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 px-0 py-0 backdrop-blur-md sm:px-6 sm:py-10">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default"
      />

      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`${row.symbol} evidence`}
        className="relative z-10 w-full max-w-[760px] bg-[#0a1022]/88 shadow-[0_40px_120px_rgba(0,0,0,0.65)] backdrop-blur-xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6 sm:px-7">
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logo}
              alt=""
              aria-hidden="true"
              width={44}
              height={44}
              className="h-11 w-11 rounded-full"
            />
            <div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-display text-[22px] font-semibold leading-none text-ink">
                  {meta?.name ?? row.name}
                </span>
                <span className="num text-[14px] text-ink-3">{row.symbol}</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 text-[13px] text-ink-3">
                <span className="num">rank {row.rank}</span>
                <span aria-hidden="true" className="text-ink-3/50">
                  ·
                </span>
                <span className="num">
                  {row.positions.rankable} to {row.positions.selfReported}
                </span>
                <span aria-hidden="true" className="text-ink-3/50">
                  ·
                </span>
                <span className="num">{places(row.placesMoved)} places</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 -mt-1.5 rounded-full p-2 text-ink-3 transition-colors hover:bg-ink/10 hover:text-ink"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="px-6 pb-7 pt-6 sm:px-7">
          <section>
            <h3 className="font-hero text-[12.5px] font-semibold uppercase tracking-[0.18em] text-ink-3">
              Our read
            </h3>
            <div className="mt-3 flex flex-col gap-1.5">
              {findings.length > 0 ? (
                findings.map((finding) => (
                  <p
                    key={finding.text}
                    className={`font-hero text-[19px] font-semibold leading-snug ${finding.tone}`}
                  >
                    {finding.text}
                  </p>
                ))
              ) : (
                <p className="font-hero text-[19px] font-semibold leading-snug text-cyan">
                  {row.hasReport
                    ? "Nothing in this record contradicts itself"
                    : "No report on record, and nothing else contradicts itself"}
                </p>
              )}
            </div>
          </section>

          <section className="mt-7">
            <h3 className="label">The four caps</h3>
            <div className="mt-4 grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
              {ORDER.map((basis) => {
                const value = row.caps[basis];
                return (
                  <div
                    key={basis}
                    className="flex items-baseline justify-between gap-3"
                  >
                    <span className="text-[13px] text-ink-3">
                      {capMeta[basis].label}
                    </span>
                    <span className="num text-[15px] text-ink">
                      {value === null ? "not in this basis" : usd(value)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="mt-7">
            <h3 className="label">What the claim is worth</h3>
            <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-3.5 sm:grid-cols-4">
              {metrics.map((item) => (
                <div key={item.label}>
                  <dt className="text-[12px] text-ink-3">{item.label}</dt>
                  <dd className="num mt-1 text-[15px] text-ink">{item.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="mt-7">
            <h3 className="label">From CoinMarketCap</h3>
            <div className="mt-4">
              {status === "loading" ? (
                <p className="text-[14px] text-ink-3">loading metadata</p>
              ) : status === "error" ? (
                <p className="text-[14px] text-ink-3">
                  metadata unavailable right now, the numbers above come from the
                  listing response
                </p>
              ) : (
                <>
                  <p className="max-w-[76ch] text-[14px] leading-relaxed text-ink-2">
                    {meta?.description
                      ? `${meta.description.slice(0, 300)}${
                          (meta.description.length ?? 0) > 300 ? "..." : ""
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
                    className="text-[13.5px] text-accent-2 transition-colors hover:text-ink"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            </div>
          </section>

          <details className="mt-7">
            <summary className="cursor-pointer text-[13px] text-ink-3">
              raw response slice
            </summary>
            <pre className="num mt-3 max-h-[220px] overflow-auto text-[11.5px] leading-relaxed text-ink-2">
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
