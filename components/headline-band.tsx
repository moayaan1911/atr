import type { AuditSummary } from "@/lib/audit";
import { count, places, usd } from "@/lib/format";

/** The six numbers the report hangs on, set as a row rather than as cards. */
export default function HeadlineBand({ summary }: { summary: AuditSummary }) {
  const climb = summary.largestClimb;
  const fall = summary.largestFall;
  const total = summary.withReport + summary.withoutReport;
  const reportedShare = Math.round(
    (summary.withReport / Math.max(total, 1)) * 100
  );

  const stats = [
    {
      label: "Coins with a report",
      value: count(summary.withReport),
      note: `of ${count(total)}, ${reportedShare} percent`,
      tone: "text-ink",
    },
    {
      label: "Would change rank",
      value: count(summary.movers),
      note: "on their own claim",
      tone: "text-ink",
    },
    {
      label: "Largest climb",
      value: climb ? places(climb.places) : "none",
      note: climb ? climb.symbol : "no climb",
      tone: "text-cyan",
    },
    {
      label: "Largest fall",
      value: fall ? places(fall.places) : "none",
      note: fall ? fall.symbol : "no fall",
      tone: "text-accent-2",
    },
    {
      label: "Unbacked display",
      value: usd(summary.unbackedUsd),
      note: `${count(summary.unbackedCoins)} coins`,
      tone: "text-ink",
    },
    {
      label: "Contradictions",
      value: count(summary.contradictions.total),
      note: `${count(summary.contradictions.real)} real`,
      tone: "text-rose",
    },
  ];

  return (
    <section className="section-line">
      <div className="mx-auto grid max-w-[1280px] grid-cols-2 gap-x-8 gap-y-10 px-5 py-12 sm:grid-cols-3 sm:px-8 lg:grid-cols-6">
        {stats.map((stat) => (
          <div key={stat.label}>
            <div
              className={`num text-[clamp(1.7rem,2.7vw,2.3rem)] leading-none font-medium ${stat.tone}`}
            >
              {stat.value}
            </div>
            <div className="mt-3 text-[11px] uppercase tracking-[0.14em] text-ink-3">
              {stat.label}
            </div>
            <div className="mt-1 text-[13.5px] text-ink-2">{stat.note}</div>
          </div>
        ))}
      </div>
    </section>
  );
}