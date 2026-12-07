"use client";

import { useMemo, useRef, useState, type MouseEvent } from "react";

import type { CoinRow } from "@/lib/types";
import { places, ratio } from "@/lib/format";

const WIDTH = 1200;
const HEIGHT = 190;
const MID = HEIGHT / 2;
const SPAN = HEIGHT / 2 - 16;

/**
 * Vertical offset for one tick, square root scaled so small moves stay readable.
 * @param row Row to place.
 * @param maxMove Largest absolute move in the set, which sets the scale.
 * @returns Offset in SVG units, negative for a climb.
 */
function offsetFor(row: CoinRow, maxMove: number): number {
  if (row.placesMoved === 0) return 0;
  const scale = Math.sqrt(Math.abs(row.placesMoved) / maxMove);
  return -Math.sign(row.placesMoved) * scale * SPAN;
}

/**
 * Colour role for one tick.
 * @param row Row to colour.
 * @returns A CSS colour value.
 */
function colorFor(row: CoinRow): string {
  if (!row.hasReport) return "var(--sev-none)";
  if (row.claimRatio !== null && row.claimRatio > 5) return "var(--sev-real)";
  return row.placesMoved >= 0 ? "var(--cyan)" : "var(--accent-2)";
}

/**
 * Horizontal position of a tick inside the view box.
 * @param index Position in rank order.
 * @param count Rows in the strip.
 * @returns X in SVG units.
 */
function xFor(index: number, count: number): number {
  return (index / Math.max(count - 1, 1)) * WIDTH;
}

/**
 * The horizon. One tick per coin in rank order: above the line it climbs on its
 * own claim, below the line it falls, flat grey means the project reports
 * nothing at all. The whole book in one glance, no row opened.
 */
export default function HorizonStrip({
  rows,
  selectedId,
  onSelect,
}: {
  rows: CoinRow[];
  selectedId: number | null;
  onSelect: (row: CoinRow) => void;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const ordered = useMemo(
    () => [...rows].sort((left, right) => left.rank - right.rank),
    [rows]
  );

  // A fold rather than a spread into Math.max, so the argument count never depends
  // on how many rows the page carries.
  const maxMove = useMemo(
    () => ordered.reduce((most, row) => Math.max(most, Math.abs(row.placesMoved)), 1),
    [ordered]
  );

  // Ticks are batched into one path per colour and opacity instead of one element
  // per coin. Five hundred lines meant every pointer move re-rendered five hundred
  // nodes to highlight one of them; now the static ticks are built once and only
  // the highlighted ticks are drawn separately.
  const tickPaths = useMemo(() => {
    const groups = new Map<string, { key: string; color: string; opacity: number; d: string[] }>();

    ordered.forEach((row, index) => {
      const x = xFor(index, ordered.length).toFixed(1);
      const end = (MID + offsetFor(row, maxMove)).toFixed(1);
      const opacity = row.hasReport ? 0.68 : 0.28;
      const color = colorFor(row);
      const key = `${color}|${opacity}`;
      const group = groups.get(key) ?? { key, color, opacity, d: [] };
      group.d.push(`M${x} ${MID}L${x} ${end}`);
      groups.set(key, group);
    });

    return [...groups.values()];
  }, [ordered, maxMove]);

  /** The ticks that are highlighted right now, at most one hovered and one selected. */
  const highlights = useMemo(() => {
    const marks: { key: string; x: number; end: number; color: string }[] = [];

    const mark = (key: string, index: number) => {
      const row = ordered[index];
      if (row === undefined) return;
      marks.push({
        key,
        x: xFor(index, ordered.length),
        end: MID + offsetFor(row, maxMove),
        color: colorFor(row),
      });
    };

    if (hovered !== null) mark("hovered", hovered);
    if (selectedId !== null) {
      const index = ordered.findIndex((row) => row.id === selectedId);
      if (index >= 0) mark("selected", index);
    }

    return marks;
  }, [hovered, selectedId, ordered, maxMove]);

  const active = hovered === null ? null : (ordered[hovered] ?? null);

  const handleMove = (event: MouseEvent<SVGRectElement>) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return;
    const relative = (event.clientX - box.left) / box.width;
    const index = Math.round(relative * (ordered.length - 1));
    setHovered(Math.min(Math.max(index, 0), ordered.length - 1));
  };

  return (
    <section id="horizon" className="later">
      <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 sm:py-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="h-sec text-ink">The horizon</h2>
            <p className="mt-3 max-w-[56ch] text-[16px] leading-relaxed text-ink-2">
              Every coin in rank order, drawn as one tick. Height is how far it
              moves on its own claim; the flat grey ticks report nothing at all.
            </p>
          </div>
          <div className="num min-h-[44px] text-[13px] leading-relaxed text-ink-3 sm:text-right">
            {active ? (
              <>
                <div className="text-[15px] text-ink">{active.symbol}</div>
                <div>
                  rank {active.positions.rankable} to{" "}
                  {active.positions.selfReported}, {places(active.placesMoved)}
                </div>
                <div>{ratio(active.claimRatio)} claim</div>
              </>
            ) : (
              <div className="text-[13px]">hover a tick for its coin</div>
            )}
          </div>
        </div>

        <div className="mt-10">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="h-auto w-full"
            role="img"
            aria-label="One tick per coin in rank order, height showing how far each coin moves on its own reported figure"
          >
            <line
              x1="0"
              x2={WIDTH}
              y1={MID}
              y2={MID}
              stroke="var(--line-strong)"
              strokeDasharray="4 6"
            />
            {tickPaths.map((group) => (
              <path
                key={group.key}
                d={group.d.join("")}
                stroke={group.color}
                strokeWidth={1.6}
                strokeOpacity={group.opacity}
                fill="none"
              />
            ))}
            {highlights.map((mark) => (
              <line
                key={mark.key}
                x1={mark.x}
                x2={mark.x}
                y1={MID}
                y2={mark.end}
                stroke={mark.color}
                strokeWidth={3.4}
                strokeOpacity={1}
              />
            ))}
            <rect
              x="0"
              y="0"
              width={WIDTH}
              height={HEIGHT}
              fill="transparent"
              onMouseMove={handleMove}
              onMouseLeave={() => setHovered(null)}
              onClick={() => {
                if (hovered !== null && ordered[hovered]) onSelect(ordered[hovered]);
              }}
              style={{ cursor: hovered === null ? "default" : "pointer" }}
            />
          </svg>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-3">
          <span>
            above the line climbs, largest {places(maxMove)}
          </span>
          <span>
            below the line falls, largest {places(-maxMove)}
          </span>
        </div>
      </div>
    </section>
  );
}