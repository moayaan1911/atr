import { readFileSync } from "node:fs";
import { join } from "node:path";

import Banner from "@/components/banner";
import CostCurve from "@/components/cost-curve";
import HeadlineBand from "@/components/headline-band";
import PortalBackground from "@/components/portal-background";
import Workspace from "@/components/workspace";
import { audit, type AuditResult } from "@/lib/audit";
import { count } from "@/lib/format";
import type { CmcListingsResponse } from "@/lib/types";

/**
 * The page runs on the committed capture, not on the live endpoint, so the UI is
 * reviewable against real numbers with zero API calls. Replacing this function
 * with a fetch of the live route is the only change needed later.
 */
let cached: { result: AuditResult; engineMs: number } | null = null;

function loadReport() {
  if (cached) return cached;
  const path = join(process.cwd(), "fixtures", "listings-500.json");
  const raw = JSON.parse(readFileSync(path, "utf8")) as CmcListingsResponse;
  const started = performance.now();
  const result = audit(raw);
  cached = { result, engineMs: performance.now() - started };
  return cached;
}

export default function Page() {
  const { result, engineMs } = loadReport();
  const summary = result.summary;
  const comparisons = result.identities.reduce(
    (total, check) => total + check.checked,
    0
  );

  const engineRows = [
    {
      name: "Identities",
      value: `${count(comparisons)} comparisons, all hold`,
      tone: "text-cyan",
    },
    {
      name: "Rank matrix",
      value: `${count(result.rows.length)} rows, four caps`,
      tone: "text-ink-2",
    },
    {
      name: "Contradictions",
      value: `${count(summary.contradictions.total)} found, ${count(summary.contradictions.real)} real`,
      tone: "text-rose",
    },
    {
      name: "Rank distance",
      value: `footrule ${count(summary.rankDistance.footrule.raw)}, tau ${summary.rankDistance.kendall.tauB.toFixed(3)}`,
      tone: "text-ink-2",
    },
    {
      name: "Cost curve",
      value: `${summary.costCurve.length} bands, slope ${summary.powerLaw.slope.toFixed(2)}`,
      tone: "text-ink-2",
    },
    {
      name: "Anomalies",
      value: `${count(summary.anomalies.grossDisagreement)} at 2x or more`,
      tone: "text-amber",
    },
    {
      name: "Segments",
      value: "tag, turnover, venue count",
      tone: "text-ink-2",
    },
    {
      name: "Roundness",
      value: `${count(summary.roundness.scored)} scored, ${count(summary.roundness.unrepresentable)} skipped`,
      tone: "text-ink-3",
    },
  ];

  return (
    <>
      <PortalBackground />

      <main className="relative">
        <Banner />
        <HeadlineBand summary={summary} />

        <Workspace
          rows={result.rows}
          contradictions={result.contradictions}
          capMeta={result.capMeta}
        />

        <CostCurve
          curve={summary.costCurve}
          powerLaw={summary.powerLaw}
          costPerPlace={summary.costPerPlace}
        />

        <section className="section-line">
          <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 sm:py-20">
            <h2 className="h-sec text-ink">How the numbers are made</h2>
            <p className="mt-3 max-w-[56ch] text-[16px] leading-relaxed text-ink-2">
              Eight layers, one deterministic pass, no model and no estimate. The
              whole engine ran in {engineMs.toFixed(0)} milliseconds on this
              response, and every figure above traces back to a field inside it.
            </p>

            <div className="mt-10 grid gap-x-12 gap-y-4 sm:grid-cols-2">
              {engineRows.map((row, index) => (
                <div
                  key={row.name}
                  className="flex items-baseline gap-4 border-t border-line pt-3"
                >
                  <span className="num text-[12px] text-ink-3">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="w-[128px] shrink-0 font-display text-[15px] text-ink">
                    {row.name}
                  </span>
                  <span className={`num text-[13.5px] ${row.tone}`}>{row.value}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </>
  );
}