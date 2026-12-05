const LINKS = [
  {
    label: "Website",
    href: "https://moayaan.com",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.6 2.6 2.6 15.4 0 18M12 3c-2.6 2.6-2.6 15.4 0 18" />
      </svg>
    ),
  },
  {
    label: "GitHub",
    href: "https://github.com/moayaan1911",
    icon: (
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.1-1.47-1.1-1.47-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.88 1.52 2.34 1.08 2.9.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.1.39-2 1.03-2.7-.1-.26-.45-1.29.1-2.7 0 0 .84-.27 2.75 1.03a9.5 9.5 0 0 1 5 0c1.9-1.3 2.74-1.03 2.74-1.03.55 1.41.2 2.44.1 2.7.64.7 1.03 1.6 1.03 2.7 0 3.85-2.35 4.7-4.58 4.94.36.31.68.92.68 1.86v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
      </svg>
    ),
  },
];

/** The whole navigation: the title, and two links. Nothing else. */
export default function SiteNav() {
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-line/60 bg-base/55 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between px-5 sm:px-8">
        <span className="font-display text-[15px] font-medium tracking-tight text-ink">
          Audit the Rank
        </span>
        <nav className="flex items-center gap-1">
          {LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              target="_blank"
              rel="noreferrer noopener"
              aria-label={link.label}
              className="flex h-9 w-9 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-ink/8 hover:text-ink"
            >
              <span className="h-[18px] w-[18px]">{link.icon}</span>
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}