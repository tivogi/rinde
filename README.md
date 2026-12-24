# Ticket Largo

The same groceries hang from one rail, a receipt for every supermarket in Argentina. **Each one is as long as its price.** Push the cart through the months and watch the red part grow.

![Ten receipts hang side by side. The white part is what the groceries cost in August 2024 and the red part is what was added since](docs/img/page.png)

Fourteen products cost from $79,670 to $95,696 in Greater Buenos Aires on 23 December 2026, depending on the supermarket. In August 2024 they cost from $50,804 to $55,360.

> Not published yet. `cd web && npm ci && npm run dev` opens it on your computer. The page is in Spanish and English.

## What is in it

- **1.3 billion prices** over 107 days, from August 2024. Every large chain in Argentina must report its prices to the government every day.
- **A cart you fill yourself** from 118 products, in six regions and up to ten chains, with or without that day's offers. The address of the page holds the cart, so a link shares it.
- **A map of 2,338 branches** that says where your own cart costs less, down to the street.
- **A test against the statistics office**, with the rules written before the results. It includes the part that failed.

## Is it right?

INDEC, the statistics office, publishes the average price of some products. We work out the same average from our data and compare. All of it is in [docs/EVALUATION.md](docs/EVALUATION.md).

| Question | Shelf prices | Simplest rival |
|---|---:|---:|
| Price of 35 goods, median gap with the official one | **4.5%** | |
| Change of each good in three months, mean miss | **2.6 points** | 3.4 points |
| Change of each good in twelve months, mean miss | **4.8 points** | 9.3 points |
| Monthly change of all packaged food, mean miss | 0.37 points | **0.26 points** |

The rival in the second and third rows assumes that everything rises alike. In the last row it repeats last month's official figure, **and it wins**. So the page shows products, shops and baskets, and offers no measure of inflation. Why, in [ADR 0007](docs/adr/0007-no-index-on-the-page.md).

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

- **The collector came first**, because the source erases every file after a week. It runs by itself every day at 19:00.
- **Fair comparisons.** Same bar codes, same quantities, both dates. The browser looks for the largest set of shops that list the same products, and names what stays out ([ADR 0003](docs/adr/0003-matched-basket.md)).
- **Gaps are marked and never invented** ([ADR 0004](docs/adr/0004-gaps-stay-gaps.md)).
- **A strange day cannot break the page.** The export checks the new files against the live ones and refuses a jump that makes no sense.
- **No server.** The prices of every product in every branch travel in 71 KB, and the browser does the sums.

More in [ARCHITECTURE](docs/ARCHITECTURE.md), [DESIGN](docs/DESIGN.md) and the [decisions](docs/adr/README.md).

## Run it

You need [uv](https://docs.astral.sh/uv/) and Node 22.

```
cd web && npm ci && npm run dev            # the page, with the files in this repository

cd collector && uv sync && uv run python -m collector --limit 1     # one day: 330 MB down, 110 MB stored
cd warehouse && uv sync
uv run dbt build --profiles-dir .          # models and data tests
uv run ticket official && uv run ticket evaluate
uv run ticket export
```

Tests: `uv run pytest` in `collector` and `warehouse`; `npm test`, `npm run build` and `npm run e2e` in `web`. On Windows, `collector/schedule.ps1` creates the daily task. When something breaks, [RUNBOOK](docs/RUNBOOK.md).

## Limits

Only large retailers report: no corner shops, butchers or markets. Discounts from banks are not in the data. Before December 2026 there is one day a week at best, and nobody saved April to June 2026. This is not the official price index.

## Others who did it first

- [catdevnull](https://github.com/catdevnull/sepa-precios-metadata/blob/main/index.md) has saved the source since 2024 and keeps it public. Without those copies this project would start in December 2026.
- [precios_sepa](https://github.com/RodrigoSchmitz1/precios_sepa) builds price indices from the same data with dbt, and is live.
- [Índice Changuito](https://github.com/enri-escaray/indice-changuito) follows a basket over time.

What this one adds: a receipt that is the chart, the check of each product against INDEC, and the cart priced in every branch.

## Credits

Prices: [SEPA, Precios Claros](https://datos.produccion.gob.ar/dataset/sepa-precios), Government of Argentina, CC BY 4.0. Official averages: [INDEC](https://www.indec.gob.ar/). Towns: [Georef](https://www.argentina.gob.ar/georef). Outline: [Natural Earth](https://www.naturalearthdata.com/), public domain. Type: [Archivo](https://github.com/Omnibus-Type/Archivo), OFL.

Built with [Claude Code](https://claude.com/claude-code). The prompts for each stage are in [prompts](prompts/README.md).
