import { Suspense } from "react";

import Banner from "@/components/banner";
import HeroStats, { TerminalFrame } from "@/components/hero-stats";
import PortalBackground from "@/components/portal-background";
import Questions from "@/components/questions";
import Report from "@/components/report";
import StructuredData from "@/components/structured-data";

/**
 * The hero figures land a moment after the title, so the terminal frame holds
 * the space while the scan runs and the page never shifts.
 */
function StatsPending() {
  return (
    <TerminalFrame status="audit --top 500">
      <span className="text-ink-3">connecting to the listings endpoint</span>
    </TerminalFrame>
  );
}

/** The report arrives behind the hero, so the title never waits on the scan. */
function ScanPending() {
  return (
    <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 sm:py-20">
      <p className="label">scanning</p>
      <p className="num mt-4 text-[13.5px] text-ink-3">
        requesting the live top 500 from /v1/cryptocurrency/listings/latest
      </p>
    </div>
  );
}

export default function Page() {
  return (
    <>
      <PortalBackground />

      <main className="relative">
        <Banner>
          <Suspense fallback={<StatsPending />}>
            <HeroStats />
          </Suspense>
        </Banner>

        <Suspense fallback={<ScanPending />}>
          <Report />
        </Suspense>

        <Questions />
      </main>

      <StructuredData />
    </>
  );
}
