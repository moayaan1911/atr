import Link from "next/link";

import { AUTHOR_SITE, GITHUB_REPO } from "@/lib/links";

/** Shared stroke settings, so four marks drawn by hand still look like one set. */
const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.4,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

/** The GitHub mark, filled because it is a brand mark rather than a drawing. */
function GithubMark() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.4 7.4 0 0 1 2-.27c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A7.995 7.995 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

/** A person, for the one link that leads to a person rather than a page. */
function DevMark() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" {...STROKE}>
      <circle cx="8" cy="5.4" r="2.6" />
      <path d="M2.9 13.5c0-2.4 2.3-4.1 5.1-4.1s5.1 1.7 5.1 4.1" />
    </svg>
  );
}

/** A question mark in a ring, for the questions. */
function FaqMark() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" {...STROKE}>
      <circle cx="8" cy="8" r="6.2" />
      <path d="M6.25 6.15a1.8 1.8 0 0 1 3.5.65c0 1.2-1.75 1.55-1.75 2.75" />
      <circle cx="8" cy="11.5" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Two ends and the winding path between them, for how the numbers are made. */
function HowMark() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" {...STROKE}>
      <circle cx="3.7" cy="4" r="1.8" />
      <circle cx="12.3" cy="12" r="1.8" />
      <path d="M5.5 4h2.2a2.3 2.3 0 0 1 0 4.6h-.4a2.3 2.3 0 0 0 0 4.6h2.4" />
    </svg>
  );
}

/** The mark that stands in for the site name on a narrow screen. */
function HomeMark() {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none">
      <ellipse cx="10" cy="10" rx="8.4" ry="5.6" stroke="var(--cyan)" strokeOpacity="0.45" transform="rotate(-18 10 10)" />
      <ellipse cx="10" cy="10" rx="1.9" ry="1.3" stroke="var(--cyan)" strokeOpacity="0.9" transform="rotate(-6 10 10)" />
      <circle cx="10" cy="10" r="1.15" fill="var(--cyan)" />
    </svg>
  );
}

/** Shared look for every item in the bar. */
const item =
  "flex items-center gap-1.5 text-[12px] leading-none text-ink-3 transition-colors hover:text-ink focus-visible:text-ink focus-visible:outline-none";

/**
 * The bar across the top. Four destinations and nothing else: the repository, the
 * person who wrote it, the questions, and how the numbers are produced. Each one
 * carries its own mark, and the height stays fixed at forty pixels so the bar never
 * eats the hero. Below the small breakpoint the labels drop away and the marks stay,
 * which keeps four targets on one line on a phone instead of wrapping.
 * @returns The site navigation.
 */
export default function Nav() {
  return (
    <header className="sticky top-0 z-50 border-b border-line/70 bg-[var(--veil)] backdrop-blur-md">
      <nav
        aria-label="Site"
        className="mx-auto flex h-10 w-full max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-8"
      >
        <Link href="/" className={`${item} font-medium`} aria-label="Audit the Rank, home">
          <HomeMark />
          <span className="hidden sm:inline">Audit the Rank</span>
        </Link>

        <ul className="flex items-center gap-4 sm:gap-6">
          <li>
            <a
              href={GITHUB_REPO}
              target="_blank"
              rel="noopener noreferrer"
              className={item}
              aria-label="Source on GitHub"
              title="Source on GitHub"
            >
              <GithubMark />
              <span className="hidden sm:inline">GitHub</span>
            </a>
          </li>
          <li>
            <a
              href={AUTHOR_SITE}
              target="_blank"
              rel="noopener noreferrer"
              className={item}
              aria-label="Dev, the author site"
              title="Dev"
            >
              <DevMark />
              <span className="hidden sm:inline">Dev</span>
            </a>
          </li>
          <li>
            <Link href="/faq" className={item} aria-label="Questions" title="Questions">
              <FaqMark />
              <span className="hidden sm:inline">FAQ</span>
            </Link>
          </li>
          <li>
            <Link href="/how-it-works" className={item} aria-label="How it works" title="How it works">
              <HowMark />
              <span className="hidden sm:inline">How it works</span>
            </Link>
          </li>
        </ul>
      </nav>
    </header>
  );
}
