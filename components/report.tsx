/**
 * The live report.
 *
 * Scans the listings endpoint on every request, then renders the evidence
 * strip, the headline band, the workspace and the cost curve. When the scan
 * cannot produce a report, it renders the reason instead of an empty page.
 */

import CostCurve from "@/components/cost-curve";
import HeadlineBand from "@/components/headline-band";
import Workspace from "@/components/workspace";
import { count } from "@/lib/format";
import { scanLive, type ScanFailure } from "@/lib/scan-live";

/**
 * Renders a capture timestamp for the evidence strip.
 * @param value ISO timestamp from the API status block.
 * @returns A readable UTC stamp, or the raw value when it cannot be parsed.
 */
function stamp(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return `${parsed.toISOString().slice(0, 19).replace("T", " ")} UTC`;
}

/**
 * What the page shows when the scan produced no report, naming the cause.
 * @param failure Failure returned by the scan.
 * @returns A readable panel, never a blank section.
 */
function ScanFailurePanel({ failure }: { failure: ScanFailure }) {
  return (
    <section className="section-line">
      <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 sm:py-20">
        <p className="label">scan unavailable</p>
        <h2 className="h-sec mt-4 text-ink">{failure.title}</h2>
        <p className="mt-5 max-w-[64ch] text-[16px] leading-relaxed text-ink-2">
          {failure.detail}
        </p>
        <p className="mt-4 max-w-[64ch] text-[16px] leading-relaxed text-ink-2">
          {failure.remedy}
        </p>

        <div className="mt-9 flex flex-wrap gap-x-10 gap-y-2 text-[13.5px] text-ink-3">
          <span className="num">kind {failure.kind}</span>
          <span className="num">http {failure.status}</span>
          <span className="num">cmc code {failure.code ?? "none"}</span>
        </div>
      </div>
    </section>
  );
}

/** The scan, the audit and every section that reads from them. */
export default async function Report() {
  const outcome = await scanLive();

  if (!outcome.ok) return <ScanFailurePanel failure={outcome.failure} />;

  const { result, evidence } = outcome.report;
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

  const evidenceFields = [
    { label: "captured", value: stamp(evidence.capturedAt) },
    { label: "endpoint", value: "/v1/cryptocurrency/listings/latest" },
    { label: "rows", value: count(evidence.scanned) },
    { label: "credits", value: count(evidence.credits) },
    { label: "upstream", value: `${count(evidence.upstreamMs)} ms` },
    { label: "engine", value: `${count(evidence.engineMs)} ms` },
  ];

  return (
    <>
      <section className="section-line">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-baseline gap-x-10 gap-y-3 px-5 py-5 sm:px-8">
          <span className="label">live response</span>
          {evidenceFields.map((field) => (
            <span key={field.label} className="flex items-baseline gap-2 text-[13px]">
              <span className="text-ink-3">{field.label}</span>
              <span className="num text-ink-2">{field.value}</span>
            </span>
          ))}
        </div>
      </section>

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
            upstream call answered in {count(evidence.apiMs)} milliseconds and
            the whole engine ran in {count(evidence.engineMs)} milliseconds on
            this response, and every figure above traces back to a field inside
            it.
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
    </>
  );
}
