/**
 * The six headline numbers, printed as terminal output beside the banner title.
 *
 * The report runs the same scan, so this resolves from the hold the report has
 * already filled instead of calling upstream a second time.
 */

import type { ReactNode } from "react";

import type { AuditSummary } from "@/lib/audit";
import { count, places, usd } from "@/lib/format";
import { scanLive } from "@/lib/scan-live";

/**
 * The terminal frame. Loading, failure and loaded states all sit inside it, so
 * the hero never shifts when the scan lands.
 * @param status Text for the title bar.
 * @param children Body of the terminal.
 * @returns The framed panel.
 */
export function TerminalFrame({
  status,
  children,
}: {
  status: string;
  children: ReactNode;
}) {
  return (
    <div className="w-full overflow-hidden rounded-lg border border-line bg-base-2/70">
      <div className="flex items-center gap-1.5 border-b border-line px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-rose/60" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber/60" />
        <span className="h-2.5 w-2.5 rounded-full bg-cyan/60" />
        <span className="num ml-2 text-[11.5px] text-ink-3">{status}</span>
      </div>
      <div className="num px-4 py-4 text-[12.5px] leading-[2]">{children}</div>
    </div>
  );
}

/**
 * One line of terminal output: a named figure on the left, the figure on the
 * right, the way a shell prints a summary.
 * @param label Name of the figure.
 * @param value The figure itself.
 * @param tone Colour role for the value.
 * @returns A single row.
 */
function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-6">
      <span className="text-ink-3">{label}</span>
      <span className={tone}>{value}</span>
    </div>
  );
}

/**
 * The hero figures, or the reason there are none.
 * @returns A terminal panel carrying either the numbers or the named failure.
 */
export default async function HeroStats() {
  const outcome = await scanLive();

  if (!outcome.ok) {
    const failure = outcome.failure;
    return (
      <TerminalFrame status="audit --top 500">
        <Row label="scan" value={failure.kind} tone="text-rose" />
        <Row label="http" value={String(failure.status)} tone="text-ink-2" />
        <Row
          label="cmc code"
          value={failure.code === null ? "none" : String(failure.code)}
          tone="text-ink-2"
        />
      </TerminalFrame>
    );
  }

  const summary: AuditSummary = outcome.report.result.summary;
  const total = summary.withReport + summary.withoutReport;
  const share = Math.round((summary.withReport / Math.max(total, 1)) * 100);
  const climb = summary.largestClimb;
  const fall = summary.largestFall;

  return (
    <TerminalFrame status="audit --top 500">
      <Row
        label="coins with a report"
        value={`${count(summary.withReport)} / ${count(total)} (${share}%)`}
        tone="text-ink"
      />
      <Row
        label="would change rank"
        value={count(summary.movers)}
        tone="text-ink"
      />
      <Row
        label="largest climb"
        value={climb ? `${climb.symbol} ${places(climb.places)}` : "none"}
        tone="text-cyan"
      />
      <Row
        label="largest fall"
        value={fall ? `${fall.symbol} ${places(fall.places)}` : "none"}
        tone="text-accent-2"
      />
      <Row
        label="unbacked display"
        value={usd(summary.unbackedUsd)}
        tone="text-ink"
      />
      <Row
        label="contradictions"
        value={`${count(summary.contradictions.total)} (${count(summary.contradictions.real)} real)`}
        tone="text-rose"
      />
    </TerminalFrame>
  );
}
