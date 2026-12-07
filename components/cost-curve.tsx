import type { CostBand, PowerLawFit } from "@/lib/l4-cost-curve";
import { usd } from "@/lib/format";

/**
 * What one rank place costs. Bars are logarithmic because the range runs from
 * ten billion dollars a place to a hundred thousand, and a linear bar would
 * flatten the bottom three bands into nothing.
 */
export default function CostCurve({
  curve,
  powerLaw,
  costPerPlace,
}: {
  curve: CostBand[];
  powerLaw: PowerLawFit;
  costPerPlace: { rank10: number; rank100: number; rank500: number };
}) {
  const max = curve.reduce((most, band) => Math.max(most, band.medianUsd), 1);

  return (
    <section className="later">
      <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 sm:py-20">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="h-sec text-ink">What a place costs</h2>
            <p className="mt-3 max-w-[54ch] text-[16px] leading-relaxed text-ink-2">
              The dollars needed to gain one place, measured from the response at
              each depth. Rank is expensive at the top and nearly free at the
              bottom.
            </p>
          </div>
          <div className="num text-[13px] leading-relaxed text-ink-3 sm:text-right">
            <div>
              log(cap) = {powerLaw.intercept.toFixed(2)} {powerLaw.slope.toFixed(2)}{" "}
              x log(position)
            </div>
            <div>R2 {powerLaw.r2.toFixed(4)} over {powerLaw.n} coins</div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-4">
          {curve.map((band) => {
            const width = (Math.log10(band.medianUsd) / Math.log10(max)) * 100;
            return (
              <div
                key={`${band.from}-${band.to}`}
                className="flex items-center gap-4"
              >
                <span className="num w-[92px] shrink-0 text-[13.5px] text-ink-3">
                  {band.from} to {band.to}
                </span>
                <div className="h-[18px] flex-1 rounded-full bg-ink/8">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-accent to-accent-2"
                    style={{ width: `${Math.max(width, 1.5)}%` }}
                  />
                </div>
                <span className="num w-[100px] shrink-0 text-right text-[14px] text-ink">
                  {usd(band.medianUsd)}
                </span>
              </div>
            );
          })}
        </div>

        <p className="mt-8 max-w-[92ch] text-[14.5px] text-ink-3">
          Fitted per place: rank 10 costs {usd(costPerPlace.rank10)}, rank 100
          costs {usd(costPerPlace.rank100)}, rank 500 costs{" "}
          {usd(costPerPlace.rank500)}.
        </p>
      </div>
    </section>
  );
}