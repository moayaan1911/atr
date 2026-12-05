export default function Banner() {
  return (
    <section className="relative mx-auto w-full max-w-[1280px] px-5 pt-28 pb-14 sm:px-8 sm:pt-36 sm:pb-20">
      <h1 className="mt-5 font-display text-[clamp(2.9rem,8vw,6rem)] font-semibold leading-[0.92] tracking-[-0.03em] text-ink">
        Audit the Rank
      </h1>

      <p className="mt-6 max-w-[34ch] text-[clamp(1.15rem,2.1vw,1.6rem)] leading-snug text-ink-2">
        What the ranking would look like if the self reported supply counted.
      </p>

      <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3 text-[13.5px] text-ink-3">
        <span className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan" />
          live top 500 response
        </span>
        <span className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          measured, never estimated
        </span>
        <span className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-accent-2" />
          every number traceable to a field
        </span>
      </div>
    </section>
  );
}