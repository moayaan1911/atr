# Data contract

Locked on 5 Dec 2026 from a real capture, with definitions taken from CoinMarketCap's own supply methodology. Every number in this file comes from a live response, from CMC's published methodology, or from arithmetic over those two. Nothing here is assumed.

## 1. Capture details

| Item | Value |
| Endpoint | `GET /v1/cryptocurrency/listings/latest` |
| Query used | `start=1&limit=500&sort=market_cap&sort_dir=desc&cryptocurrency_type=all` |
| Response timestamp | 2026-12-05T12:07:27.848Z |
| Coins returned | 500 |
| Coins CMC tracks in total | 7,763 (`status.total_count`) |
| Credits spent | 2 (`status.credit_count`) |
| Server elapsed | 51 ms |
| Fixture on disk | `fixtures/listings-500.json` |
| Script that captured it | `scripts/capture.mjs` |
| Plan on the key at capture time | Basic, 15,000 credits per month, 50 requests per minute |
| Plan check | `GET /v1/key/info`, no credit cost |

Credit cost rule from the official reference: 1 credit per 250 coins returned, rounded up. Top 500 therefore costs 2 credits, which is 0.013 percent of the monthly Basic allowance, so the app can run a full scan on every page load.

## 2. Fields actually present

These are the fields the live response returned for every coin. The list is read off the capture, not off an example in the docs.

| Field | Meaning | Used for |
| `id`, `symbol`, `name`, `slug` | Identity | Keys, labels, links |
| `cmc_rank` | CMC's rank as displayed | The ranking CMC publishes |
| `quote.USD.price` | Price | Converts every supply into a cap |
| `quote.USD.market_cap` | Circulating Market Cap | The cap CMC ranks by |
| `circulating_supply` | Public float supply CMC uses | Rankable supply |
| `minted_market_cap` | Minted Market Cap, defined below | Second cap basis |
| `total_supply` | Total supply net of burns | Minted cap basis |
| `quote.USD.fully_diluted_market_cap` | Fully Diluted Valuation | Third cap basis |
| `max_supply` | Maximum supply where one exists | FDV basis, with total supply as fallback |
| `self_reported_market_cap` | The cap the project reports | Fourth cap basis |
| `self_reported_circulating_supply` | The supply the project reports | Supply disagreement |
| `num_market_pairs`, `quote.USD.volume_24h`, `cex_volume_24h`, `dex_volume_24h` | Venue and volume context | Liquidity conditioning |
| `tags` | CMC tags, for example `stablecoin` | Segmentation |
| `date_added`, `infinite_supply`, `market_cap_dominance`, `last_updated` | Age and disclosure | Drilldown |

Two notes that matter:

- `is_active` did not appear in the live response, even though it appears in a documentation example. The capture wins.
- `tvl_ratio` did appear and remains undefined anywhere we can cite. It is out of scope for v0.

## 3. CMC's own definitions, verified one by one

CMC's supply methodology page defines four different market caps for the same asset, ranked there in descending order of valuation. Two of them are named in the response itself, and one is missing from the response entirely.

| CMC definition | Source of the definition | Reproduced from this capture |
| **Fully Diluted Valuation** = maximum supply x price | CMC supply methodology | FDV equals `max_supply x price` on 300 coins, and `total_supply x price` on 199 coins where there is no max supply. 499 of 499 checked, zero exceptions |
| **Minted Market Cap** = total supply net of burns x price | CMC supply methodology | `minted_market_cap` equals `total_supply x price` on 499 of 499 checked |
| **Unlocked Market Cap** = unlocked circulating supply x price | CMC supply methodology | Not reproducible. This endpoint exposes no unlocked supply field |
| **Circulating Market Cap** = public float x price | CMC supply methodology, and the cap CMC actually ranks by | `quote.USD.market_cap` equals `circulating_supply x price` on 500 of 500 |
| Self-reported figure | CMC self-reporting dashboard policy | `self_reported_market_cap` equals `self_reported_circulating_supply x price` on 330 of 330 |

The two caps CMC derives from a rounded input are checked at a relative tolerance of 1e-4, because the supply they multiply is rounded in the response; the worst measured deviation is 1.4e-5. The two caps shown side by side are checked at 1e-6 and hold exactly.

The policy sentence that this whole project rests on, from the same page: a project's self-reported circulating supply is displayed "alongside the CMC-verified CS ... irrespective of the methodology used) **without any ranking implications**". The same page states that coins are ranked by Circulating Market Cap and that the aspiration is to "mitigate rank manipulation", that many actors have every incentive to inflate their figure, and that a project attempting to inflate supply "will be permanently disqualified from the rankings".

## 4. The locked metrics

**Exact decomposition.** Because the circulating cap is exactly public float times price and the reported cap is exactly the reported supply times price, the whole disagreement lives in the supply. No modeling is required.

- `displayed` = `quote.USD.market_cap`, `reported` = `self_reported_market_cap` (`null` when nothing was reported)
- `claim_ratio` = reported divided by displayed, which by the identities above equals reported supply divided by CMC supply
- `unbacked_displayed` = max(displayed minus reported, 0)
- `claim_inflation` = max(reported minus displayed, 0)

**Four cap bases and the rank matrix.** Every coin carries four caps and its rank inside the scanned set under each basis: rankable (CMC), minted, fully diluted, and self-reported, with `null`-report coins left on the rankable basis. `rank_places_moved` = position under the rankable basis minus position under the self-reported basis, so a positive value means the coin climbs on its own claim. Ties break on value, then `cmc_rank`, then `id`.

**Contradiction audit, arithmetic only.** Reported supply above `max_supply`, reported supply above `total_supply`, and CMC's own `circulating_supply` above `max_supply`. A breach below 0.01 percent is classified as a rounding artifact, not a violation, so the audit never cries wolf.

**Rank field against cap order.** The response arrives ordered by `cmc_rank` and carries the cap that rank is supposed to express, so caps should fall as the rank rises. Where they do not, the record contradicts itself with no supply comparison needed at all. The capture holds 382 such rows, 47 direct inversions, and one outsized case: BTW is ranked 201 with a displayed cap of 9.28B USD while 190 coins ranked above it display less, sitting between two coins near 50M USD.

**Rank cost curve.** The USD needed to gain one rank place, measured from the empirical cap density per depth band, and analytically from the power law in section 5.

**Anomaly scores.** Modified Z score, `0.6745 x (x - median) / MAD`, over `log10(claim_ratio)`, plus each coin's residual against the market's rank-size power law. The ratio distribution is extremely tight, so the usual 3.5 cut off flags 134 of the 330 reporting coins, which is a density statement rather than an outlier list. The UI therefore treats a disagreement of a factor of two or worse, 56 coins in the capture, as the headline anomaly class and shows the Z score as a continuous measure. No hand typed ratio threshold is used for the scores themselves.

**Sensitivity bands.** Reported supplies perturbed by plus and minus 1, 5 and 10 percent, then ranks recomputed, so every headline number carries a measured tolerance. No bootstrap interval is published over point estimates.

**Conditioning.** Three segment families, so every headline number can be read per slice instead of as one average: stablecoin against the rest by CMC `tags`, turnover bands (`quote.USD.volume_24h` over market cap: 10 percent or more, 1 to 10, under 1), and venue depth (`num_market_pairs`: under 25, 25 to 199, 200 or more). Each segment reports coins, report coverage, movers, unbacked USD and the median ratio, which is where the interesting split shows up: the thin-venue coins report a different figure from the broad ones.

**Manufacturing quality flag.** Trailing zero density of reported supplies, reported as a disclosure about the quality of the figure. Published guidance on digit analysis is explicit that rounding alone creates departures without fabrication, so this is never presented as an accusation. A reported supply above `Number.MAX_SAFE_INTEGER` cannot survive JSON parsing intact, so its trailing digits belong to the number format rather than to the figure the project published: those are skipped and counted, 328 scored and 2 skipped in this capture.

**Cap labelling.** Each of the four bases carries its CMC definition and the exact field path that produces it, held in the engine rather than in a component, so every number the UI prints can name its own source.

## 5. What the capture actually shows

| Finding | Value |
| Coins with a reported figure | 330 of 500 |
| Coins with nothing reported (`null`) | 170 of 500 (34 percent) |
| Coins that would change rank on their own claim | 327 |
| Largest climb | SMART, position 471 to 8, up 463 places, ratio 1,339x |
| Second largest climb | ALEO, position 367 to 14, up 353 places, ratio 291x |
| Largest fall | USDG, position 27 to 482, down 455 places, ratio 0.004x |
| Coins in the top 50 that would climb | 3 |
| Displayed exceeds the project figure | 169 coins, 32.0B USD in total |
| Project figure exceeds displayed | 92 coins |
| Reported supply above a supply ceiling | 42 in total: 20 real breaches, 22 rounding level breaches |
| CMC's own supply above max supply | 1 (SNX, 1.4 percent) |
| Reported figure disagrees by a factor of two or more | 56 coins |
| Rank field against the cap order it expresses | 382 rows, 47 direct inversions, worst BTW, rank 201 with a 9.28B USD cap |

Rank cost curve, measured on the capture, median USD needed per rank place:

| Depth band | USD per place |
| Ranks 1 to 10 | 10,201 M |
| Ranks 10 to 50 | 96 M |
| Ranks 50 to 100 | 10.8 M |
| Ranks 100 to 250 | 0.77 M |
| Ranks 250 to 500 | 0.10 M |

Rank-size power law over the 500 displayed caps, ordered by size: `log(cap) = 27.382 - 1.698 x log(position)`, R squared 0.9964. The exponent is steeper than classic Zipf, which is itself a reportable finding, and the fit gives both an analytic cost per place and a residual per coin for anomaly detection. Fitting against `cmc_rank` instead of the size order gives a shallower 1.592 with R squared 0.8754, and the gap between the two fits is itself the rank-versus-cap disagreement measured above.

Real contradiction breaches, worst first, as a percentage by which the reported supply exceeds the ceiling:

| Coin | Ceiling breached | Breach |
| AR | total supply and max supply | 9.99e13 percent |
| ALEO | total supply | 22,112 percent |
| OKB | total supply and max supply | 1,074 percent |
| SMART | total supply and max supply | 976 percent |
| WUSD | total supply | 876 percent |
| RALLY | total supply | 294 percent |
| JST | total supply | 23.5 percent |
| PONS | total supply and max supply | 15.8 percent |
| STONK | total supply | 15.3 percent |
| RWUSD | total supply | 6.6 percent |
| IOTA | total supply | 3.7 percent |

Worked examples a reader can check by hand:

- **SMART**: displayed 0.02B, reported 31.12B, ratio 1,339x. Ranks 8th in the set on its own claim against a displayed position of 471.
- **USDC**: displayed 68.80B, reported 60.89B. CMC shows more than the issuer reports, so it falls when ranked on the reported figure.
- **HYPE**: displayed 14.31B, reported 19.06B, ratio 1.33x. A large coin where the reported figure is the higher one.
- **AR**: reported supply 65,561,785,905,600,340,000 against a max supply of 66,000,000. Twelve orders of magnitude, the clearest artifact in the set.
- **USDG**: displayed 27th, reported figure implies 482nd. Stablecoins dominate the falling side because issuers report a narrower supply than CMC counts.

Honest read of the shape: the distortion is concentrated in small, low volume coins, not in the majors, and only 3 of the top 50 climb on their own numbers. The story is not "the whole market is fake", it is "rank is cheap at the bottom of the table, here is exactly how cheap, and here are the places where the record contradicts itself".

## 6. Reproduction

Run the capture again, spending 2 credits, with the key read from `.env.local` and never printed:

```
curl -s -H "X-CMC_PRO_API_KEY: $CMC_API_KEY" \
  "https://pro-api.coinmarketcap.com/v1/cryptocurrency/listings/latest?start=1&limit=500&sort=market_cap&sort_dir=desc&cryptocurrency_type=all"
```

Plan details, free of credit cost:

```
curl -s -H "X-CMC_PRO_API_KEY: $CMC_API_KEY" \
  "https://pro-api.coinmarketcap.com/v1/key/info"
```

## 7. Out of scope for v0

Rank history per coin, OHLCV, community and content endpoints, RWA endpoints, anything requiring a paid tier, Unlocked Market Cap, and `tvl_ratio`. Each of these needs its own capture and its own citable definition before it can appear in the UI.

## 8. Sources

- CMC supply methodology, the four market cap definitions, the verification process, and the self-reported policy: https://support.coinmarketcap.com/hc/en-us/articles/360043396252-Supply-Circulating-Total-Max
- CMC self-reporting dashboard announcement: https://coinmarketcap.com/academy/article/onboard-your-project-to-the-self-reporting-dashboard-srd
- Listings Latest fields, parameters and credit rule: https://coinmarketcap.com/api/documentation/pro-api-reference/cryptocurrency/
- Key Info endpoint: https://coinmarketcap.com/api/documentation/pro-api-reference/tools/
- Plan limits: https://coinmarketcap.com/api/pricing/
- Modified Z score using median and MAD: https://www.itl.nist.gov/div898/handbook/eda/section3/eda35h.htm
- Benford's law limitations, why rounding alone is not fabrication: https://www.ctc-global.com/articles/article-benford
- Zipf's law and rank-size distributions: https://en.wikipedia.org/wiki/Zipf%27s_law
