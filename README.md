# Audit the Rank

**The FINALITY of Coin Ranks**

CoinMarketCap defines four market caps for the same coin, and its own methodology names all four: the circulating cap it ranks by, Minted Market Cap, Fully Diluted Valuation, and the figure the project reports about itself. That same methodology says a self-reported supply is displayed alongside the verified one "without any ranking implications". Audit the Rank measures what the ranking would look like if it did, and audits the contradictions inside the record itself.

Live scan, no database, every figure traceable to a field in a real API response. Built for the Build with CMC API Hackathon, Markets and Trading Tools track.

## What it shows

- The rank of every coin in the top 500 under each of the four caps CMC itself defines, and the places the self-reported figure is worth.
- Per coin: displayed cap, reported cap, the ratio, the places moved, and the unbacked part of the displayed number.
- Contradiction audit: reported supply above the coin's own max or total supply, flagged as data errors rather than signals, with rounding level breaches separated from real ones.
- Rank order audit: rows where the rank field disagrees with the cap order it is supposed to express, which contradicts the record with no supply comparison needed.
- Rank cost curve: the measured USD needed to gain one rank place, per depth band.
- Anomalies: a modified Z score over log ratios plus each coin's residual against the market's rank-size power law.
- Coins that report nothing (`null`), shown as "no report on record" instead of an invented gap.

## API endpoints used

| Endpoint | Why |
| `GET /v1/cryptocurrency/listings/latest` | The scan. Carries `cmc_rank`, `quote.USD.market_cap`, `quote.USD.price`, `quote.USD.fully_diluted_market_cap`, `circulating_supply`, `total_supply`, `max_supply`, `minted_market_cap`, `self_reported_market_cap`, `self_reported_circulating_supply`, `num_market_pairs`, `tags` |
| `GET /v1/key/info` | Confirms the plan, credit limit and rate limit before a scan. No credit cost |

Credit cost, from the official reference: 1 credit per 250 coins returned, rounded up. A top 500 scan costs 2 credits.

## The four caps, from CMC's own methodology

| CMC definition | Reproduced from the capture |
| Circulating Market Cap, public float x price, the cap CMC ranks by | `market_cap` equals `circulating_supply x price` on 500 of 500 |
| Minted Market Cap, total supply net of burns x price | `minted_market_cap` equals `total_supply x price` on 499 of 499 |
| Fully Diluted Valuation, max supply x price | equals `max_supply x price` on 300, and `total_supply x price` on 199 where there is no max supply, 499 of 499 |
| Self-reported figure | `self_reported_market_cap` equals `self_reported_circulating_supply x price` on 330 of 330 |

Unlocked Market Cap is the fourth definition on that page and the only one this endpoint cannot reproduce: it exposes no unlocked supply field. Source: https://support.coinmarketcap.com/hc/en-us/articles/360043396252-Supply-Circulating-Total-Max

## Evidence of a real API call

Capture of 5 Dec 2026, top 500, response timestamp 2026-12-05T12:07:27.848Z, credits spent 2, elapsed 51 ms. The raw response is committed at `fixtures/listings-500.json` and can be regenerated with the script in this repo.

```bash
curl -s -H "X-CMC_PRO_API_KEY: $CMC_API_KEY" \
  "https://pro-api.coinmarketcap.com/v1/cryptocurrency/listings/latest?start=1&limit=500&sort=market_cap&sort_dir=desc&cryptocurrency_type=all"
```

What that capture already shows, before any UI exists:

| Finding | Value |
| Coins with a reported figure | 330 of 500 |
| Coins with nothing reported | 170 of 500 |
| Coins that change rank on their own claim | 327 |
| Largest climb | SMART, 471 to 8, up 463 places |
| Largest fall | USDG, 27 to 482, down 455 places |
| Displayed cap above the project figure | 32.0B USD across 169 coins |
| Reported supply above a supply ceiling | 19 real breaches, 22 rounding level |
| CMC's own supply above max supply | 1 coin, SNX at 1.4 percent |
| Reported figure off by a factor of two or more | 56 coins |
| Reported supplies too large for the number format | 2, skipped from the digit disclosure |
| Rank field against the cap order it expresses | 382 rows, worst BTW, rank 201 with a 9.28B USD cap while 190 coins ranked above it show less |
| Rank cost, ranks 1 to 10 | 10,201 M USD per place |
| Rank cost, ranks 250 to 500 | 0.10 M USD per place |

Full definitions, every locked metric and the worked examples: `docs/data-contract.md`.

## Run locally

```bash
npm install
# add CMC_API_KEY to .env.local, then
npm run dev
```

The same report is served as JSON, for anything that wants the numbers without the page: `GET /api/audit?limit=500&start=1`. Add `&refresh=1` to bypass the 120 minute hold.

Capture a fresh response from the API (spends 2 credits):

```bash
node scripts/capture.mjs 500
```

## The engine

Eight layers, deterministic and pure: the four arithmetic identities, the rank matrix under each cap basis, rank distance between the two books (Spearman footrule and Kendall tau-b on midranks), the empirical rank cost curve and its power law fit, modified Z scores over the log ratios and residuals, sensitivity bands that perturb every reported supply by 1, 5 and 10 percent, segment splits by tag, turnover and venue count, and a trailing zero disclosure for report quality. No clock, no network, no randomness: the same response always produces the same result.

```bash
npm test        # 20 tests against the committed capture
npm run typecheck
```

## Status

Steps 1 to 3 of the dev flow are complete. The data contract is locked against a real capture and against CMC's published definitions, the engine is implemented and tested, 20 tests pass against the committed response, and the page serves a real scan, held in the process for 120 minutes.

The scan lives in `lib/scan-live.ts` and is served two ways: the report calls it directly on every request, and `GET /api/audit` returns the same report as JSON. A refused call answers with the upstream HTTP status, the CMC error code and a readable reason, so a bad key, a spent minute limit, a spent monthly credit limit, a timeout, an unreachable host or an unexpected payload shape each render as a named failure instead of a blank page. A completed scan is held in the server process for 120 minutes, keyed by page size and offset, so reloading the page does not spend credits again. A top 500 scan costs 2 credits and Basic carries 15,000 a month. A held answer is never dressed up as a fresh one: the evidence strip reads `cached response` with the age of the capture, or `live response` when the numbers were fetched for that request. `?refresh=1` ignores the hold and scans again, which is how the freshness of the live path gets demonstrated. Failures are never held. The hold lives in the process, so on a serverless host each instance keeps its own and a cold start scans again.

Next is a review round on the built app, then deployment, the demo video, the X post and the submission.

## Notes

- Zero em dashes, anywhere in this repository.
- The API key lives in `.env.local`, which is gitignored. It is never printed, never committed, and never exposed to the browser.
