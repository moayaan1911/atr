"use client";

import { useMemo, useState } from "react";

import type { CapBasis, CoinRow } from "@/lib/types";
import { count, places, ratio, usd } from "@/lib/format";

type Density = "compact" | "comfortable";

const BASIS_OPTIONS: { key: CapBasis; label: string }[] = [
  { key: "rankable", label: "circulating" },
  { key: "minted", label: "minted" },
  { key: "fullyDiluted", label: "fully diluted" },
  { key: "selfReported", label: "self reported" },
];

const CLAIM_OPTIONS = [
  { key: "all", label: "any claim", min: null as number | null },
  { key: "2x", label: "claim 2x or more", min: 2 },
  { key: "5x", label: "claim 5x or more", min: 5 },
  { key: "under", label: "claim below displayed", min: 0 },
];

const CONTROL =
  "border-0 border-b border-line bg-transparent pb-1 text-[14px] text-ink focus:border-accent-2 focus:outline-none";

/** Small logo, straight from the CMC static host, no API call. */
function CoinLogo({ id, symbol }: { id: number; symbol: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://s2.coinmarketcap.com/static/img/coins/64x64/${id}.png`}
      alt=""
      aria-hidden="true"
      width={22}
      height={22}
      loading="lazy"
      decoding="async"
      className="h-[22px] w-[22px] shrink-0 rounded-full"
      data-symbol={symbol}
    />
  );
}

/** The raw table. Type is large enough to read, and no box is drawn around it. */
export default function RankTable({
  rows,
  selectedId,
  onSelect,
}: {
  rows: CoinRow[];
  selectedId: number | null;
  onSelect: (row: CoinRow) => void;
}) {
  const [query, setQuery] = useState("");
  const [basis, setBasis] = useState<CapBasis>("rankable");
  const [claim, setClaim] = useState("all");
  const [reportOnly, setReportOnly] = useState(false);
  const [density, setDensity] = useState<Density>("comfortable");
  const [visible, setVisible] = useState(60);

  const filtered = useMemo(() => {
    const rule = CLAIM_OPTIONS.find((option) => option.key === claim);
    const needle = query.trim().toLowerCase();

    return rows
      .filter((row) => {
        if (reportOnly && !row.hasReport) return false;
        if (needle.length > 0) {
          const hit =
            row.symbol.toLowerCase().includes(needle) ||
            row.name.toLowerCase().includes(needle);
          if (!hit) return false;
        }
        if (rule?.min === null || rule?.min === undefined) return true;
        if (!row.hasReport || row.claimRatio === null) return false;
        if (rule.key === "under") return row.claimRatio < 1;
        return row.claimRatio >= rule.min;
      })
      .sort((left, right) => left.positions[basis] - right.positions[basis]);
  }, [rows, query, basis, claim, reportOnly]);

  const shown = filtered.slice(0, visible);
  const cellY = density === "compact" ? "py-2" : "py-3.5";

  return (
    <section id="table" className="veil-light">
      <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 sm:py-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="h-sec text-ink">Every coin, all four caps</h2>
            <p className="mt-3 max-w-[56ch] text-[16px] leading-relaxed text-ink-2 lg:max-w-none">
              Sort the table on any cap. The claim column is the project's own
              figure divided by the cap the exchange shows.
            </p>
          </div>
          <span className="num text-[13px] text-ink-3">
            {count(filtered.length)} of {count(rows.length)} rows
          </span>
        </div>

        <div className="mt-8 flex flex-wrap items-end gap-x-8 gap-y-4">
          <label className="flex flex-col gap-1">
            <span className="label">Search</span>
            <span className="relative flex items-center">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="pointer-events-none absolute left-0 top-1/2 h-[19px] w-[19px] -translate-y-1/2 text-ink-3"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4.4 4.4" />
              </svg>
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setVisible(60);
                }}
                placeholder="search coin or ticker"
                className={`${CONTROL} h-11 w-[290px] pl-8 text-[16.5px] placeholder:text-ink-3`}
              />
            </span>
          </label>

          <label className="flex flex-col gap-1">
            <span className="label">Rank on</span>
            <select
              value={basis}
              onChange={(event) => setBasis(event.target.value as CapBasis)}
              className={CONTROL}
              aria-label="Rank the table on which cap basis"
            >
              {BASIS_OPTIONS.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="label">Filter</span>
            <select
              value={claim}
              onChange={(event) => {
                setClaim(event.target.value);
                setVisible(60);
              }}
              className={CONTROL}
              aria-label="Filter by claim size"
            >
              {CLAIM_OPTIONS.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 pb-1 text-[14px] text-ink-2">
            <input
              type="checkbox"
              checked={reportOnly}
              onChange={(event) => {
                setReportOnly(event.target.checked);
                setVisible(60);
              }}
              className="h-4 w-4 accent-accent"
            />
            reported only
          </label>

          <button
            type="button"
            onClick={() =>
              setDensity(density === "compact" ? "comfortable" : "compact")
            }
            className="pb-1 text-[14px] text-ink-3 underline decoration-line underline-offset-4 hover:text-ink"
          >
            {density === "compact" ? "roomier rows" : "tighter rows"}
          </button>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line-strong">
                <th className="label py-3 pr-4 font-normal">#</th>
                <th className="label py-3 pr-4 font-normal">Coin</th>
                <th className="label py-3 pr-4 text-right font-normal">
                  Circulating
                </th>
                <th className="label py-3 pr-4 text-right font-normal">Minted</th>
                <th className="label py-3 pr-4 text-right font-normal">Diluted</th>
                <th className="label py-3 pr-4 text-right font-normal">
                  Self reported
                </th>
                <th className="label py-3 pr-4 text-right font-normal">Claim</th>
                <th className="label py-3 pr-4 text-right font-normal">Places</th>
                <th className="label py-3 font-normal">Flags</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => {
                const isSelected = selectedId === row.id;
                return (
                  <tr
                    key={row.id}
                    onClick={() => onSelect(row)}
                    className={`cursor-pointer border-b border-line/50 transition-colors ${
                      isSelected ? "bg-accent/10" : "hover:bg-ink/6"
                    }`}
                  >
                    <td className={`num pr-4 ${cellY} text-[13.5px] text-ink-3`}>
                      {row.positions[basis]}
                    </td>
                    <td className={`pr-4 ${cellY}`}>
                      <span className="flex items-center gap-2.5">
                        <CoinLogo id={row.id} symbol={row.symbol} />
                        <span className="num text-[14.5px] text-ink">
                          {row.symbol}
                        </span>
                        <span className="max-w-[160px] truncate text-[13px] text-ink-3">
                          {row.name}
                        </span>
                      </span>
                    </td>
                    <td
                      className={`num pr-4 ${cellY} text-right text-[14px] text-ink-2`}
                    >
                      {usd(row.caps.rankable)}
                    </td>
                    <td
                      className={`num pr-4 ${cellY} text-right text-[14px] text-ink-2`}
                    >
                      {row.caps.minted === null ? "·" : usd(row.caps.minted)}
                    </td>
                    <td
                      className={`num pr-4 ${cellY} text-right text-[14px] text-ink-2`}
                    >
                      {row.caps.fullyDiluted === null
                        ? "·"
                        : usd(row.caps.fullyDiluted)}
                    </td>
                    <td className={`num pr-4 ${cellY} text-right text-[14px]`}>
                      {row.hasReport && row.caps.selfReported !== null ? (
                        <span className="text-ink">{usd(row.caps.selfReported)}</span>
                      ) : (
                        <span className="text-[12.5px] italic text-ink-3">
                          no report on record
                        </span>
                      )}
                    </td>
                    <td
                      className={`num pr-4 ${cellY} text-right text-[14px] ${
                        row.claimRatio !== null && row.claimRatio > 5
                          ? "text-rose"
                          : row.claimRatio !== null && row.claimRatio < 1
                            ? "text-accent-2"
                            : "text-ink-2"
                      }`}
                    >
                      {ratio(row.claimRatio)}
                    </td>
                    <td
                      className={`num pr-4 ${cellY} text-right text-[14px] ${
                        row.placesMoved > 0
                          ? "text-cyan"
                          : row.placesMoved < 0
                            ? "text-accent-2"
                            : "text-ink-3"
                      }`}
                    >
                      {places(row.placesMoved)}
                    </td>
                    <td className={`${cellY}`}>
                      <span className="flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-[0.1em]">
                        {row.claimRatio !== null && row.claimRatio > 5 ? (
                          <span className="text-rose">claim</span>
                        ) : null}
                        {row.rankOutOfOrder ? (
                          <span className="text-ink-3">order</span>
                        ) : null}
                        {row.anomalous ? (
                          <span className="text-amber">z</span>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {visible < filtered.length ? (
          <button
            type="button"
            onClick={() => setVisible(visible + 120)}
            className="mt-6 text-[14px] text-ink-2 underline decoration-line underline-offset-4 hover:text-ink"
          >
            show {Math.min(120, filtered.length - visible)} more of{" "}
            {count(filtered.length)}
          </button>
        ) : (
          <p className="mt-6 text-[13px] text-ink-3">end of the scanned set</p>
        )}
      </div>
    </section>
  );
}