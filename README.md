<div align="center">

<img src="./assets/card.png" alt="Audit the Rank: the finality of coin ranks" width="100%" />

# Audit the Rank

**The FINALITY of Coin Ranks**

Four market caps, four implied ranks, and the contradictions inside the CoinMarketCap record,
measured on a live top 500 response.

[![License](https://img.shields.io/badge/license-MIT-22c55e)](./LICENSE.md)
[![Next.js](https://img.shields.io/badge/Next.js-16.5-000000)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)](https://www.typescriptlang.org)
[![Tests](https://img.shields.io/badge/tests-30%20passing-22c55e)](./test)
[![Database](https://img.shields.io/badge/database-none-8b5cf6)](#)
[![Upstream](https://img.shields.io/badge/upstream-CoinMarketCap%20API-f59e0b)](https://coinmarketcap.com/api/)
[![Demo](https://img.shields.io/badge/demo-watch%20the%20video-ff0000?logo=youtube&logoColor=white)](https://youtu.be/JLP7NjoZOZE)

[Watch the demo](https://youtu.be/JLP7NjoZOZE) · [Live app](https://audittherank.vercel.app) · [Data contract](docs/data-contract.md) · [License](LICENSE.md) · Routes: `/`, `/faq`, `/how-it-works`

</div>

---

> CoinMarketCap defines four market caps for the same coin. Its own supply methodology names all
> four, and it says a self-reported supply is displayed beside the verified one
> "without any ranking implications".
>
> This tool measures what the ranking would look like if it did.

A coin's rank is a position in a list. That position is built from one supply figure while three
other supply figures sit in the same record, each implying a different place. Nothing in the
response flags the disagreement. Audit the Rank puts all four caps side by side, re-ranks the book
under each one, and prints the contradictions instead of smoothing them away.

One request. No database, no cron, no model deciding a number. Every figure traces back to a field
path in a real API response.

---

## What the record does not say out loud

From the capture committed to this repository: top 500, response timestamp `2026-12-05T12:07:27.848Z`,
2 credits, 51 ms.

| Finding | Value |
|---|---|
| Rows whose published rank disagrees with the order of their own caps | **382** of 500 |
| Worst case | BTW, ranked 201 on a 9.28B USD cap while 190 coins ranked above it show less |
| Coins that change rank on their own claim | **327** |
| Worst single case | SMART climbs 471 to 8, USDG falls 27 to 482 |
| Reported figure off by a factor of two or more | **56** |
| Displayed cap above the project's own figure | **32.0B USD** across 169 coins |
| Supply ceiling breaches | **42**, of which **20** survive a rounding check |
| CoinMarketCap's own supply above max supply | 1, SNX, by 1.4 percent |
| Coins reporting nothing at all | **170** of 500, shown as no report on record |
| Cost of one rank place, ranks 1 to 10 | 10,201M USD per place |
| Cost of one rank place, ranks 250 to 500 | 0.10M USD per place |

Every figure above is recomputable with `npm test` against the committed capture.

---

## The four caps, from CoinMarketCap's own methodology

The only difference between the four is which supply gets multiplied by the price.

| Cap | Supply it uses | Field |
|---|---|---|
| Circulating Market Cap, the one the ranking uses | circulating supply, public float | `quote.USD.market_cap` |
| Minted Market Cap | total supply net of burns | `minted_market_cap` |
| Fully Diluted Valuation | maximum supply | `quote.USD.fully_diluted_market_cap` |
| Self-reported figure | the supply the project reports for itself | `self_reported_market_cap` |

Verified against the capture: circulating equals `circulating_supply x price` on 500 of 500 rows,
minted on 499 of 499, fully diluted on 499 of 499 (300 on max supply, 199 falling back to total
supply), and the self-reported figure on 330 of 330.

Unlocked Market Cap is the fourth definition on that page and the only one this endpoint cannot
reproduce, because it exposes no unlocked supply field. That gap is written down rather than
filled in.

---

## Architecture

```mermaid
flowchart LR
    A["CoinMarketCap<br/>listings/latest"] -->|"one request, 2 credits"| B["scan-live.ts<br/>time boxed fetch, payload check"]
    B --> C["audit.ts<br/>eight deterministic layers"]
    C --> D["Report"]
    D --> E["Page<br/>horizon, funnel, table, curve"]
    D --> F["GET /api/audit<br/>the same report as JSON"]
```

Every request takes that path, and the hold in the middle is what stops a reload from spending
credits twice:

```mermaid
sequenceDiagram
    autonumber
    participant R as Reader
    participant N as Route
    participant H as In process hold
    participant C as CoinMarketCap
    R->>N: GET /
    N->>H: key is limit plus offset
    alt held answer younger than 120 minutes
        H-->>N: stored report with the age of its capture
    else nothing held
        N->>C: listings/latest
        C-->>N: 500 coins
        N->>H: store for 120 minutes
    end
    N-->>R: report, capture timestamp, credits spent
```

---

## Quick start

Three commands, nothing to configure, no services to stand up.

```bash
# 1. Clone
git clone https://github.com/moayaan1911/atr.git
cd atr

# 2. Add your own key, server side only. .env.example lists what gets read.
cp .env.example .env.local
#    then set CMC_API_KEY inside .env.local

# 3. Run
npm install && npm run dev
```

Open `http://localhost:3000`. The key never reaches the browser: it is read in a server module, the
`.env*` files are gitignored, and `.vercelignore` keeps them out of a deployment.

---

## The engine

Eight layers, pure and deterministic. Same response in, same table out, to the row. No clock, no
network, no randomness, no threshold typed by hand.

| Layer | What it does |
|---|---|
| `l1` | Proves the four arithmetic identities, then runs the ceiling checks and separates rounding from a real breach |
| `l2` | Builds the four caps and the rank matrix, ties broken on value, then published rank, then id |
| `l3` | Measures how far the market moved between the two books: Spearman footrule and Kendall tau-b on midranks |
| `l4` | Derives what one rank place costs, empirically per depth band and analytically from the power law fit |
| `l5` | Scores anomalies two ways: modified Z over log ratios, and residuals against the rank-size power law |
| `l6` | Perturbs every reported supply by 1, 5 and 10 percent and rebuilds the ranks, so each headline states how much of itself survives |
| `l7` | Splits by tag and by liquidity proxies, because a stablecoin and an illiquid altcoin do not report supply the same way |
| `l8` | Discloses how round the reported supplies are, as a quality signal and never as an accusation |

The committed capture fits `log cap = 27.382 - 1.698 x log position` with an R squared of `0.9964`.

```bash
npm test          # 30 tests against the committed capture
npm run typecheck # strict, no suppressions
```

---

## API

| Endpoint | What it returns |
|---|---|
| `GET /api/audit?limit=500&start=1` | The whole report as JSON: rows with four caps and four ranks, the contradiction list, the summary, the cost curve |
| `GET /api/coin/:id` | Coin metadata for the drawer: logo, description, official links, tags |

`&refresh=1` on the scan endpoint ignores the hold and spends credits again. Both endpoints are rate
limited per caller, and a refusal states its reason instead of silently returning nothing.

### Caching and credits, exactly

| Call | Held | For | What defeats it |
|---|---|---|---|
| Listings scan, used by the page and by `/api/audit` | Server process, keyed by limit and offset | 120 minutes | `?refresh=1`, a cold start, or a failed scan, which is never held |
| Coin metadata, `/api/coin/:id` | Server process, per coin id, and a held answer costs the caller nothing | 120 minutes | A different coin id |
| Coin logos | Static host, browser and CDN | As long as that cache lives | A hard reload |

One top 500 scan costs 2 credits at the published rate of 1 credit per 250 rows, and the Basic tier
carries 15,000 a month. Nothing is written to a database because there is no database.

---

## Security

The app was audited before it shipped: 41 findings, 33 fixed and verified, 3 recorded as deliberate
decisions, 1 closed by another fix, and 1 deferred because the fix is upstream. The table below is
what that round produced.

| Area | What is in place |
|---|---|
| Cost abuse | Credit weighted token bucket and a concurrency ceiling per caller, so a script cannot walk the scan path and empty a month of credits |
| Cross site spend | Origin gate on the scan route, comparing full origins rather than hostnames |
| Request bounds | Whole number parsing for `start` and `limit`, a ceiling on rows, and a cache key space that cannot be flooded |
| Timeouts | Deadlines that cover the body read, not just the response headers, so a stalled body cannot pin a worker |
| Payload trust | Every field the audit reads is validated first, and a missing one names its own field path |
| Headers | CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS |
| Crawler cost | `/api/` is closed in `robots.txt`, answer engines included, because every call there spends a real credit |
| Secrets | Key read server side only, `no-store` on scan responses, `.vercelignore` in place, and no client side environment variable anywhere |

---

## Project layout

```
app/
  page.tsx              the audit page, scanning behind Suspense
  faq/                  the long answers
  how-it-works/         the method, layer by layer
  api/audit/            the report as JSON
  api/coin/[id]/        coin metadata for the drawer
  opengraph-image.tsx   the social card, rendered at build time
lib/
  audit.ts              composes the eight layers
  scan-live.ts          fetch, validate, hold, fail loudly
  limits.ts             the token buckets and the concurrency ceiling
  meta-cache.ts         the two hour hold for coin metadata
  links.ts              every external URL, in one place
  seo.ts                the copy a crawler reads
components/
  nav.tsx  json-ld.tsx  the bar, and the structured data
test/                   the engine and the cache, no extra dependencies
fixtures/               one real response, committed, with its timestamp
docs/data-contract.md   every field, every metric, every worked example
```

---

## FAQ

<details>
<summary><b>Does this say a coin is overvalued?</b></summary>
<br />

No, and it never will. A rank is a position in a list, not a valuation. The tool measures whether
the record agrees with itself, which is a different question from whether a price is fair.

</details>

<details>
<summary><b>Why do so many coins show nothing?</b></summary>
<br />

Because the project publishes nothing. The API returns a null rather than a zero, and about a third
of a typical top 500 is in that state. It shows in grey as no report on record, and it is
deliberately not counted as a finding beside real violations.

</details>

<details>
<summary><b>Can I reproduce the numbers?</b></summary>
<br />

Yes. The exact capture is committed at `fixtures/listings-500.json` with its timestamp, the curl is
in this file, and `npm test` recomputes every headline figure against it with no network access.

</details>

Longer answers live at `/faq`, and the method layer by layer lives at `/how-it-works`.

---

## Evidence of a real API call

The raw response is committed here and can be regenerated at any time:

```bash
curl -s -H "X-CMC_PRO_API_KEY: $CMC_API_KEY" \
  "https://pro-api.coinmarketcap.com/v1/cryptocurrency/listings/latest?start=1&limit=500&sort=market_cap&sort_dir=desc&cryptocurrency_type=all"

# or, using the script in this repo (spends 2 credits)
node scripts/capture.mjs 500
```

---

## Notes

- Zero em dashes anywhere in this repository, in code, copy or documentation.
- No model decides a number. No bootstrap interval is printed over a point estimate, because a
  fabricated distribution is not evidence. Sensitivity bands replace it.
- Not affiliated with CoinMarketCap. Their API is the only upstream, and every field this tool reads
  is named in `docs/data-contract.md`.
- Watch the 54 second demo: [youtu.be/JLP7NjoZOZE](https://youtu.be/JLP7NjoZOZE). The live app is at
  [audittherank.vercel.app](https://audittherank.vercel.app). This repository is the source of truth, and
  everything the page shows can be produced locally with your own key.

---

## License

[MIT](LICENSE.md), 2026, MD Ayaan Siddiqui. Use it, fork it, ship it.

## Credits

Built by [MD Ayaan Siddiqui](https://moayaan.com).

The code, the tests, the copy and the social card were written end to end with
Hermes Agent running DeepSeek V4.1 Flash. The direction, the review and every product decision
were the owner's.