import { FAQ } from "@/lib/faq";

/**
 * The questions the tool is usually asked, answered in the page rather than in a
 * schema only. The answers are rendered open instead of folded behind a toggle,
 * because an answer a reader has to click for is an answer an engine may decline
 * to read.
 * @returns The questions section.
 */
export default function Questions() {
  return (
    <section id="questions" className="later mx-auto w-full max-w-[1280px] px-5 pb-28 sm:px-8">
      <p className="label">questions</p>

      <dl className="mt-7 grid gap-x-14 gap-y-9 lg:grid-cols-2">
        {FAQ.map((item) => (
          <div key={item.question}>
            <dt className="text-[14px] font-medium text-ink">{item.question}</dt>
            <dd className="mt-2 max-w-[52ch] text-[13px] leading-relaxed text-ink-2">
              {item.answer}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
