# Ticket Largo

The same groceries hang from one rail, a receipt for every supermarket in Argentina. **Each one is as long as its price.** Push the cart through the months and watch the red part grow.

![Ten receipts hang side by side. The white part is what the groceries cost in August 2024 and the red part is what was added since](docs/img/page.png)

Fourteen products cost from $89,697 to $95,696 in Greater Buenos Aires on 23 December 2026, depending on the supermarket. In August 2024 they cost from $50,888 to $55,360 in the same nine. Maxi Carrefour asks $79,670, and was not reporting yet in 2024.

> Not published yet. `cd web && npm ci && npm run dev` opens it on your computer. The page is in Spanish and English.

## What is in it

- **1.3 billion prices** over 107 days, from August 2024. Every large chain in Argentina must report its prices to the government every day.
- **A cart you fill yourself** from 118 products, in six regions and up to ten chains, with or without that day's offers. The address of the page holds the cart, so a link shares it.
- **A map of 2,382 branches** that says where your own cart costs less, down to the street.
- **A test against the statistics office**, with the rules written before the results. It includes the part that failed.

## Is it right?

INDEC, the statistics office, publishes the average price of some products. We work out the same average for 35 of them and compare. The simplest rival needs no shelf data: it assumes that everything rises alike or, in the last row, that last month repeats.

| Question | Shelf prices | Simplest rival | |
|---|---:|---:|---|
| Price of one good in one month, median gap | 6.4% | | |
| Change of a food in three months, mean miss | **2.6 points** | 3.7 points | We win |
| Change of a cleaning, care or alcohol product in three months | 2.8 points | 2.9 points | No difference |
| Change of any of them in one month | 1.7 points | 1.6 points | No difference |
| Monthly change of all packaged food | 0.38 points | **0.26 points** | **We lose** |

So the page shows products, shops and baskets, and offers no measure of inflation ([ADR 0007](docs/adr/0007-no-index-on-the-page.md)). Intervals, every product and every month are in [EVALUATION](docs/EVALUATION.md). The rules were written first, and the three mistakes found later are told with their before and after in the [protocol](docs/EVALUATION-PROTOCOL.md).

The clean test of the index starts now: each month's estimate is committed to [forecasts](forecasts) before INDEC publishes.

## How it works

```mermaid
flowchart LR
  A[Official files<br/>erased every week] --> B[Collector]
  B --> C[(Parquet by date)]
  C --> D[DuckDB and dbt]
  D --> E{{Contracts<br/>and a guard}}
  E --> F[(Small files)]
  F --> G[Static page]
  I[INDEC] --> H[Evaluation]
  D --> H
```

- **The collector came first**, because the source erases every file after a week. It runs by itself every day at 19:00. The models and the page run while Dagster is open, and catch up with the days they missed.
- **Fair comparisons.** Same bar codes, same quantities, both dates. The browser looks for the largest set of shops that list the same products, and names what stays out ([ADR 0003](docs/adr/0003-matched-basket.md)).
- **Gaps are marked and never invented** ([ADR 0004](docs/adr/0004-gaps-stay-gaps.md)).
- **A strange day cannot break the page.** The export checks the new files against the live ones and refuses a jump that makes no sense.
- **No server.** The prices of every product in every branch travel in 69 KB, and the browser does the sums.

More in [ARCHITECTURE](docs/ARCHITECTURE.md), [DESIGN](docs/DESIGN.md) and the [decisions](docs/adr/README.md).

## Run it

You need [uv](https://docs.astral.sh/uv/) and Node 22.

```
cd web && npm ci && npm run dev            # the page, with the files in this repository

cd collector && uv sync && uv run python -m collector --limit 1     # one day: 330 MB down, 110 MB stored
cd warehouse && uv sync
uv run dbt build --profiles-dir .          # models and data tests
uv run ticket official && uv run ticket evaluate
uv run ticket forecast                     # from day 20: the month's estimate, written once
uv run ticket export
```

Tests: `uv run pytest` in `collector` and `warehouse`; `npm test`, `npm run build` and `npm run e2e` in `web`. On Windows, `collector/schedule.ps1` creates the daily task. When something breaks, [RUNBOOK](docs/RUNBOOK.md).

## Limits

Only large retailers report: no corner shops, butchers or markets. Discounts from banks are not in the data. Before December 2026 there is one day a week at best, and none from April to June 2026 in the public copies we know. This is not the official price index.

The cart that opens the page was chosen by hand, and changed once after its results were known, because in Greater Buenos Aires the first one could only be compared on 10 of its 14 products and in 8 of 10 shops. The first one rose from 60% to 71% there, and this one from 64% to 79%. Your own cart will give another number: that is what the page is for.

## Others who did it first

- [catdevnull](https://github.com/catdevnull/sepa-precios-metadata/blob/main/index.md) has saved the source since 2024 and keeps it public. Without those copies this project would start in December 2026.
- [precios_sepa](https://github.com/RodrigoSchmitz1/precios_sepa) builds price indices from the same data, also with dbt, and is live.
- [Índice Changuito](https://github.com/enri-escaray/indice-changuito) follows a basket over time.

What this one brings: a receipt that is the chart, a published check of each product against INDEC, with its failures, and your cart priced in every branch.

## Credits

Prices: [SEPA, Precios Claros](https://datos.produccion.gob.ar/dataset/sepa-precios), Government of Argentina, CC BY 4.0. Official averages: [INDEC](https://www.indec.gob.ar/). Towns: [Georef](https://www.argentina.gob.ar/georef). Outline: [Natural Earth](https://www.naturalearthdata.com/), public domain. Type: [Archivo](https://github.com/Omnibus-Type/Archivo), OFL.

Built with [Claude Code](https://claude.com/claude-code). The prompts for each stage are in [prompts](prompts/README.md).
