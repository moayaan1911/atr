"use client";

import { useEffect } from "react";

/**
 * What a reader sees when a render throws.
 *
 * The scan and the coin modal each report their own failures by name for
 * everything they can classify, so this catches what is left: an unanticipated
 * fault becomes a readable panel with a way to try again, rather than the
 * framework's default page.
 *
 * There is no `global-error.tsx` beside this one on purpose. That file replaces
 * the root layout, which is where the stylesheet and the fonts are loaded, so it
 * would render an unstyled panel in exchange for catching a class of fault this
 * app cannot realistically hit. Recorded in the audit rather than left implicit.
 * @param props The error Next caught, and the reset callback that retries the segment.
 * @returns The failure panel.
 */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("The page threw while rendering:", error);
  }, [error]);

  return (
    <main className="relative">
      <section className="section-line">
        <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 sm:py-20">
          <p className="label">render failed</p>
          <h2 className="h-sec mt-4 text-ink">This section could not be drawn</h2>
          <p className="mt-5 max-w-[64ch] text-[16px] leading-relaxed text-ink-2">
            Something in the page threw while it was rendering. The scan reports its
            own failures by name, so this is the layer above it, and the reason has
            been written to the log.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-8 text-[14px] text-ink-2 underline decoration-line underline-offset-4 hover:text-ink"
          >
            try this section again
          </button>
        </div>
      </section>
    </main>
  );
}