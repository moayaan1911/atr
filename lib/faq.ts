/**
 * The questions this tool is most often asked, kept as data so the visible
 * answers and the FAQ structured data are literally the same sentences. A
 * schema that promises answers the page does not show is a penalty, not a win.
 */

/** One question and the answer the page shows for it. */
export type FaqItem = {
  question: string;
  answer: string;
};

/** The questions, in the order they are shown and marked up. */
export const FAQ: readonly FaqItem[] = [
  {
    question: "What does Audit the Rank measure?",
    answer:
      "It reads a live top 500 response from CoinMarketCap and puts four market caps beside every coin: the reported cap, the cap its circulating supply implies, the cap its fully diluted supply implies, and the cap the project reports for itself. Each of those implies a rank. The tool shows where the ranks disagree and by how much.",
  },
  {
    question: "Where does the data come from?",
    answer:
      "A live request to the listings endpoint on every scan, held in a short cache so a refresh does not spend the allowance twice. Nothing is stored between visits and no price history is kept.",
  },
  {
    question: "What is a rank contradiction?",
    answer:
      "A coin whose own numbers put it in two places at once. It may sit at 118 on the reported cap while its circulating supply would place it at 74. Both figures come from the same record, which is what makes the disagreement worth looking at.",
  },
  {
    question: "Does a high rank mean a coin is overvalued?",
    answer:
      "No. This tool never says a price is right or wrong. It measures whether the record agrees with itself, which is a different question from whether the market is paying a fair price.",
  },
  {
    question: "Why do some coins show no report at all?",
    answer:
      "A project that publishes no supply figure has nothing to check against, so it stays grey and flat instead of being guessed at. Roughly a third of a typical top 500 publishes no self reported supply.",
  },
  {
    question: "Can the numbers be used outside the page?",
    answer:
      "Yes. The same scan is available as JSON at /api/audit, with the four caps, the implied ranks and the contradiction list per coin. It is rate limited per caller, and the credit cost is stated on the page.",
  },
];
