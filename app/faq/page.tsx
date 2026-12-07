import type { Metadata } from "next";
import Link from "next/link";

import JsonLd from "@/components/json-ld";
import { SITE, siteUrl } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Questions",
  description:
    "What Audit the Rank measures, where its numbers come from, what a rank contradiction is, how the cost curve and the anomaly flags are computed, and what the tool deliberately does not do.",
  alternates: { canonical: "/faq" },
  openGraph: {
    title: `Questions | ${SITE.name}`,
    description:
      "Plain answers about what this tool measures, where the numbers come from, and what it refuses to claim.",
    url: "/faq",
  },
};

/** One question and its answer, in the order they are shown and marked up. */
type Question = { question: string; answer: string };

const QUESTIONS: readonly Question[] = [
  {
    question: "What does Audit the Rank actually measure?",
    answer:
      "It measures whether a coin's record agrees with itself. CoinMarketCap publishes four different market caps for the same coin, because each one multiplies the price by a different supply: the circulating supply it ranks by, the total supply net of burns, the maximum supply, and the supply the project reports for itself. Every one of those caps implies a rank. When two of them put a coin in different places, the record is contradicting itself, and that distance is what this tool reports. It never says whether a price is right.",
  },
  {
    question: "Where does the data come from?",
    answer:
      "One request to the CoinMarketCap listings endpoint, top 500 by default, which costs two credits. Everything a scan shows comes from that single response: no second endpoint, no joined dataset, no stored history. A scan is held in the server process for two hours under a key built from the page size and the offset, so refreshing the page re-reads the same capture instead of spending another two credits. A failed scan is never held.",
  },
  {
    question: "What counts as a rank contradiction?",
    answer:
      "A coin whose own numbers disagree about where it belongs. It may sit at 118 on the cap it is ranked by while its circulating supply would place it at 74, or its reported supply may exceed the maximum supply the project itself declares. Both figures come from the same record, which is why the disagreement is worth printing rather than smoothing over. In the capture committed to the repository, 382 rows carry a rank that disagrees with the order of their caps, and 42 breach a supply ceiling, of which 20 survive a rounding check.",
  },
  {
    question: "Does a high rank mean a coin is overvalued?",
    answer:
      "No, and the tool never makes that claim. A rank is a position in a list, not a valuation. A coin can be at rank 40 because it is genuinely large, because its float is small, or because its reported supply is optimistic. This tool measures the third possibility only in the sense of inconsistency: numbers that cannot all be true at once. Whether the market is paying a fair price is a question it does not touch.",
  },
  {
    question: "Why do some coins show no report at all?",
    answer:
      "Because the project publishes nothing. The API returns a null for the self reported cap rather than a zero, and in a typical top 500 about a third of the set is in that state. A null is shown as no report on record, in grey, and it is deliberately not treated as a finding beside real violations. Inventing a gap where a project simply stays quiet would be a false accusation dressed as data.",
  },
  {
    question: "How is the rank cost curve computed?",
    answer:
      "Two ways, printed together so neither stands alone. The empirical curve measures how much reported market cap separates consecutive ranks at each depth band, read from the scan itself. The analytical curve comes from the market's rank-size power law, fitted on the same scan, which in the committed capture is log cap = 27.382 minus 1.698 times log position with an R squared of 0.9964. The first is what the market looks like, the second is what a smooth version of it would predict, and the gap between them is the interesting part.",
  },
  {
    question: "What do the anomaly flags mean?",
    answer:
      "Two independent tests on the reported supply. The first is a modified Z score, 0.6745 times the deviation from the median divided by the median absolute deviation, over the log ratio between the reported supply and the supply CoinMarketCap lists. Anything beyond 3.5 is flagged. The second is each coin's residual against the market's rank-size power law, which catches a cap that does not fit the shape of the rest. Both thresholds are computed from the scan, not typed in by hand, and neither is an accusation of fraud.",
  },
  {
    question: "How sensitive are the results to a bad input?",
    answer:
      "Every headline number is recomputed with the reported supplies perturbed by one, five and ten percent in both directions, and the ranks are rebuilt. That is what the sensitivity bands state: how much of a conclusion survives a modest change in a single field. It replaces the usual confidence interval, which would have been a fabricated distribution built on point estimates, and a made up distribution is not evidence.",
  },
  {
    question: "Can the numbers be used outside the page?",
    answer:
      "Yes. The same scan is available as JSON from the audit endpoint, with the four caps, the implied ranks and the contradiction list per coin, and the page and the endpoint share one cache so a reader and a script in the same minute do not cost two credits. The endpoint accepts a limit and an offset, is rate limited per caller, and reports the credit cost of the page it just produced.",
  },
  {
    question: "What is stored about me?",
    answer:
      "Nothing. There are no accounts, no cookies and no analytics. The rate limiter keeps a small in memory count per caller address and forgets it as the allowance refills, and the scan cache holds market data keyed by page size and offset, not by visitor. Nothing is written to a database because there is no database.",
  },
];

/**
 * The questions page. The answers here are longer than the ones on the front
 * page, and the structured data is generated from this same array, so the markup
 * and the visible text cannot disagree.
 * @returns The questions page.
 */
export default function FaqPage() {
  const origin = siteUrl();

  const graph = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${origin}/faq#questions`,
    url: `${origin}/faq`,
    name: `Questions about ${SITE.name}`,
    isPartOf: { "@id": `${origin}/#website` },
    inLanguage: "en",
    mainEntity: QUESTIONS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };

  return (
    <>
      <main className="mx-auto w-full max-w-[880px] px-5 pb-28 pt-14 sm:px-8">
        <p className="label">Questions</p>

        <h1 className="mt-4 font-hero text-[clamp(1.9rem,5.4vw,3rem)] font-bold leading-[1.02] tracking-[-0.03em] text-ink">
          Asked, and answered plainly
        </h1>

        <p className="mt-5 max-w-[64ch] text-[15px] leading-relaxed text-ink-2">
          What the tool measures, where the numbers come from, and the things it refuses to
          claim. Every answer here is the full one.
        </p>

        <dl className="mt-14 space-y-11">
          {QUESTIONS.map((item) => (
            <div key={item.question}>
              <dt className="h-sec text-[17px] text-ink">{item.question}</dt>
              <dd className="mt-3 max-w-[70ch] text-[14.5px] leading-relaxed text-ink-2">
                {item.answer}
              </dd>
            </div>
          ))}
        </dl>

        <p className="mt-16 border-t border-line pt-7 text-[13px] leading-relaxed text-ink-3">
          How each of these numbers is produced, layer by layer, is on{" "}
          <Link href="/how-it-works" className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink">
            how it works
          </Link>
          . The source is on{" "}
          <a
            href="https://github.com/moayaan1911/atr"
            target="_blank"
            rel="noopener noreferrer"
            className="text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink"
          >
            GitHub
          </a>
          .
        </p>
      </main>

      <JsonLd data={graph} />
    </>
  );
}
