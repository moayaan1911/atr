import type { ReactNode } from "react";

/**
 * The hero. The title and the subtitle hold the left column, and the headline
 * figures arrive in the right one as terminal output, so the page opens with
 * the claim and the evidence side by side.
 * @param children The terminal panel for the right column.
 * @returns The hero section.
 */
export default function Banner({ children }: { children?: ReactNode }) {
  return (
    <section className="relative mx-auto w-full max-w-[1280px] px-5 pt-28 pb-14 sm:px-8 sm:pt-36 sm:pb-20">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-end lg:gap-14">
        <div>
          <h1 className="mt-5 font-hero text-[clamp(1.85rem,9.5vw,5.4rem)] font-bold leading-[0.92] tracking-[-0.035em] text-ink">
            Audit the Rank
          </h1>

          <p className="mt-6 max-w-[34ch] text-[clamp(1.15rem,2.1vw,1.6rem)] leading-snug text-ink-2 lg:max-w-none">
            The <span className="font-bold text-accent">FINALITY</span> of Coin
            Ranks
          </p>
        </div>

        <div className="lg:pb-2">{children}</div>
      </div>
    </section>
  );
}
