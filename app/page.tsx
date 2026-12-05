import { Suspense } from "react";

import Banner from "@/components/banner";
import PortalBackground from "@/components/portal-background";
import Report from "@/components/report";

/**
 * The shell renders immediately and the scan streams in behind it, so the
 * request time call never blocks the first paint.
 */
function ScanPending() {
  return (
    <section className="section-line">
      <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 sm:py-20">
        <p className="label">scanning</p>
        <p className="num mt-4 text-[13.5px] text-ink-3">
          requesting the live top 500 from /v1/cryptocurrency/listings/latest
        </p>
      </div>
    </section>
  );
}

export default function Page() {
  return (
    <>
      <PortalBackground />

      <main className="relative">
        <Banner />

        <Suspense fallback={<ScanPending />}>
          <Report />
        </Suspense>
      </main>
    </>
  );
}
