"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import type { Contradiction } from "@/lib/l1-invariants";
import type { CoinRow } from "@/lib/types";
import { count, places, ratio } from "@/lib/format";

const STAGE_H = 62;
const GAP = 10;
const WIDTH = 640;
const CX = 170;
const MAXX = 300;
const MINX = 44;

type StageKey = "scanned" | "report" | "move" | "d2" | "ceiling";

interface Stage {
  key: StageKey;
  label: string;
  note: string;
  short: string;
  total: number;
  tone: string;
}

/**
 * The funnel. Everything the scan touches goes in at the top, and each step asks
 * a harder question, so what reaches the bottom is what actually contradicts the
 * exchange's own numbers.
 */
export default function Funnel({
  rows,
  contradictions,
  onSelect,
}: {
  rows: CoinRow[];
  contradictions: Contradiction[];
  onSelect: (row: CoinRow) => void;
}) {
  const [activeKey, setActiveKey] = useState<StageKey>("ceiling");
  const [boxWidth, setBoxWidth] = useState(0);
  const boardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const element = boardRef.current;
    if (element === null) return;
    const measure = () => setBoxWidth(Math.round(element.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const ceilingIds = useMemo(
    () => new Set(contradictions.map((entry) => entry.id)),
    [contradictions]
  );

  const stages = useMemo<Stage[]>(() => {
    const reporting = rows.filter((row) => row.hasReport);
    const moving = reporting.filter((row) => row.placesMoved !== 0);
    const disagree = reporting.filter(
      (row) =>
        row.claimRatio !== null && (row.claimRatio >= 2 || row.claimRatio <= 0.5)
    );
    const breaching = rows.filter((row) => ceilingIds.has(row.id));

    return [
      {
        key: "scanned",
        label: "Coins scanned",
        note: "everything in the top 500 response",
        short: "the whole response",
        total: rows.length,
        tone: "var(--ink-2)",
      },
      {
        key: "report",
        label: "Report a figure",
        note: "the project published a supply of its own",
        short: "published a supply",
        total: reporting.length,
        tone: "var(--accent-2)",
      },
      {
        key: "move",
        label: "Would change rank",
        note: "their position moves on their own claim",
        short: "rank shifts on it",
        total: moving.length,
        tone: "var(--accent)",
      },
      {
        key: "d2",
        label: "Disagree by 2x or more",
        note: "the claim differs from the displayed cap by a factor of two",
        short: "differs 2x or more",
        total: disagree.length,
        tone: "var(--amber)",
      },
      {
        key: "ceiling",
        label: "Breach a supply ceiling",
        note: "reported supply above its own max or total supply",
        short: "above its own ceiling",
        total: breaching.length,
        tone: "var(--rose)",
      },
    ];
  }, [rows, ceilingIds]);

  const maxTotal = stages.reduce((most, stage) => Math.max(most, stage.total), 1);

  // The board is measured rather than scaled, so on a phone the labels keep the
  // size they were set in instead of shrinking along with the drawing.
  const boardWidth = boxWidth > 0 ? boxWidth : WIDTH;
  const narrow = boardWidth < 560;
  const centre = narrow ? Math.max(44, Math.round(boardWidth * 0.2)) : CX;
  const widest = narrow ? Math.max(46, Math.round(boardWidth * 0.26)) : MAXX;
  const narrowest = narrow ? Math.max(16, Math.round(widest * 0.3)) : MINX;
  const figureSize = narrow ? 17 : 20;
  const labelSize = narrow ? 13 : 15;
  const noteSize = narrow ? 11.5 : 12.5;

  const widthFor = (total: number) =>
    narrowest + (total / maxTotal) * (widest - narrowest);

  const activeStage =
    stages.find((stage) => stage.key === activeKey) ?? stages[0];

  const activeRows = useMemo(() => {
    switch (activeKey) {
      case "report":
        return rows.filter((row) => row.hasReport);
      case "move":
        return rows.filter((row) => row.hasReport && row.placesMoved !== 0);
      case "d2":
        return rows.filter(
          (row) =>
            row.hasReport &&
            row.claimRatio !== null &&
            (row.claimRatio >= 2 || row.claimRatio <= 0.5)
        );
      case "ceiling":
        return rows.filter((row) => ceilingIds.has(row.id));
      default:
        return [...rows].sort((left, right) => left.rank - right.rank);
    }
  }, [activeKey, rows, ceilingIds]);

  const ceilingBySymbol = useMemo(() => {
    const map = new Map<string, Contradiction>();
    for (const entry of contradictions) map.set(entry.symbol, entry);
    return map;
  }, [contradictions]);

  const height = stages.length * (STAGE_H + GAP);

  return (
    <section id="funnel" className="section-line later">
      <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 sm:py-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="h-sec text-ink">The funnel</h2>
            <p className="mt-3 max-w-[54ch] text-[16px] leading-relaxed text-ink-2">
              Five harder questions, asked in order. Everything in the response
              enters at the top; what reaches the bottom contradicts the exchange
              with numbers from the same response.
            </p>
          </div>
          <div className="sm:text-right">
            <div className="label">Selected step</div>
            <div className="mt-1.5 font-display text-[17px] font-medium text-ink">
              {activeStage.label}
            </div>
            <div className="num text-[13px] text-ink-3">
              {count(activeStage.total)} coins
            </div>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,660px)_minmax(0,1fr)]">
          <div ref={boardRef} className="min-w-0">
            <svg
            viewBox={`0 0 ${boardWidth} ${height}`}
            className="h-auto w-full"
            role="img"
            aria-label="Funnel from coins scanned down to the coins that breach a supply ceiling"
          >
            {stages.map((stage, index) => {
              const next = stages[index + 1];
              const topW = widthFor(stage.total);
              const bottomW = next
                ? widthFor(next.total)
                : widthFor(stage.total) * 0.84;
              const y = index * (STAGE_H + GAP);
              const points = [
                `${centre - topW / 2},${y}`,
                `${centre + topW / 2},${y}`,
                `${centre + bottomW / 2},${y + STAGE_H}`,
                `${centre - bottomW / 2},${y + STAGE_H}`,
              ].join(" ");
              const isActive = stage.key === activeKey;

              return (
                <g
                  key={stage.key}
                  onClick={() => setActiveKey(stage.key)}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    x={0}
                    y={y - GAP / 2}
                    width={boardWidth}
                    height={STAGE_H + GAP}
                    fill={isActive ? "rgba(139,123,255,0.08)" : "transparent"}
                  />
                  <polygon
                    points={points}
                    fill={stage.tone}
                    fillOpacity={isActive ? 0.34 : 0.14}
                    stroke={stage.tone}
                    strokeOpacity={isActive ? 0.95 : 0.4}
                  />
                  <text
                    x={centre}
                    y={y + STAGE_H / 2 + 7}
                    textAnchor="middle"
                    fontSize={figureSize}
                    fontFamily="var(--font-mono)"
                    fill={isActive ? "var(--ink)" : "var(--ink-2)"}
                  >
                    {count(stage.total)}
                  </text>
                  <text
                    x={centre + topW / 2 + 18}
                    y={y + STAGE_H / 2 - 3}
                    fontSize={labelSize}
                    fill={isActive ? "var(--ink)" : "var(--ink-2)"}
                  >
                    {stage.label}
                  </text>
                  <text
                    x={centre + topW / 2 + 18}
                    y={y + STAGE_H / 2 + 16}
                    fontSize={noteSize}
                    fill="var(--ink-3)"
                  >
                    {narrow ? stage.short : stage.note}
                  </text>
                </g>
              );
            })}
          </svg>
          </div>

          <div>
            <div className="flex items-baseline justify-between border-b border-line pb-2">
              <span className="label">{activeStage.label}</span>
              <span className="num text-[12.5px] text-ink-3">
                {count(activeRows.length)}
              </span>
            </div>
            <div className="max-h-[360px] overflow-y-auto">
              {activeRows.slice(0, 200).map((row) => {
                const breach = ceilingBySymbol.get(row.symbol);
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => onSelect(row)}
                    className="flex w-full items-center gap-3 border-b border-line/40 py-2 text-left transition-colors hover:bg-ink/5"
                  >
                    <span className="num w-[46px] shrink-0 text-[12px] text-ink-3">
                      {row.rank}
                    </span>
                    <span className="num w-[68px] shrink-0 text-[13.5px] text-ink">
                      {row.symbol}
                    </span>
                    <span
                      className={`num w-[64px] shrink-0 text-[12.5px] ${
                        row.claimRatio !== null && row.claimRatio > 5
                          ? "text-rose"
                          : "text-ink-3"
                      }`}
                    >
                      {ratio(row.claimRatio)}
                    </span>
                    <span
                      className={`num w-[58px] shrink-0 text-[12.5px] ${
                        row.placesMoved >= 0 ? "text-cyan" : "text-accent-2"
                      }`}
                    >
                      {places(row.placesMoved)}
                    </span>
                    <span className="truncate text-[12.5px] text-ink-3">
                      {breach
                        ? `${breach.kind === "cmcAboveMax" ? "CMC supply above max" : "reported supply above ceiling"}, ${breach.severity}`
                        : row.hasReport
                          ? ""
                          : "no report on record"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <p className="mt-10 max-w-[100ch] text-[15.5px] leading-relaxed text-ink-2">
          Read it top to bottom: {count(stages[0].total)} coins go in,{" "}
          {count(stages[1].total)} report a figure of their own,{" "}
          {count(stages[2].total)} of those would change rank on that figure,{" "}
          {count(stages[3].total)} disagree with the exchange by a factor of two or
          more, and {count(stages[4].total)} declare a supply that contradicts a
          ceiling in the same response.
        </p>
      </div>
    </section>
  );
}