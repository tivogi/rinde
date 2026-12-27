# Rinde

*Rendir*, in Spanish: to make money go further.

The same groceries hang from one rail, a receipt for every supermarket in Argentina. **Each one is as long as its price.** Push the cart through the months and watch the red part grow.

**[Open it](https://tivogi.github.io/rinde/)** in your browser. There is nothing to install.

![Receipts of four supermarkets grow as 28 months go by. The white part is what the groceries cost in August 2024 and the red part is what was added since](docs/img/receipt.gif)

The whole story, 36 seconds with sound.

https://github.com/user-attachments/assets/39a62b52-f1ee-4b5b-b1eb-0cb4e2f2b9f1

Fourteen products cost from $89,697 to $95,696 in Greater Buenos Aires on 23 December 2026, depending on the supermarket. In August 2024 they cost from $50,888 to $55,360 in the same nine. Maxi Carrefour asks $79,670, and was not reporting yet in 2024.

> `cd web && npm ci && npm run dev` opens it on your computer. The page is in Spanish and English.

## What is in it

- **1.3 billion prices** over 107 days, from August 2024. Every large chain in Argentina must report its prices to the government every day.
- **18,237 products compared.** Each one is sold by two companies or more in the same region, under the same bar code: 5.9 million prices, by month and supermarket. Search them without accents and with a wrong letter, or browse 116 types.
- **A cart you fill yourself**, in six regions and up to ten chains, with or without that day's offers. The page says what each supermarket is missing, and marks a price taken from another month. The address holds the cart, so a link shares it.
- **A map of 2,382 branches** that says where your own cart costs less, down to the street.
- **A test against the statistics office**, with the rules written before the results. It includes the part that failed.

| Every supermarket | Your cart | Where it costs less |
|---|---|---|
| ![Ten receipts hang side by side, each as long as its price](docs/img/page.png) | ![A search for dulce de leche, with a price tag for each product and the receipt on the right](docs/img/cart.png) | ![A map of the branches of Greater Buenos Aires and the cheapest one of each chain](docs/img/map.png) |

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
- **Names by written rules.** Each chain shortens every product in its own way: `JABON LIQ CUIDADO RECONF DOVE REP X 220 CC`. Tables of abbreviations, brands and types turn that into one name, always the same, without a model ([ADR 0009](docs/adr/0009-every-product-two-companies-sell.md)). In a random sample of 200, the name says which product it is in 193 and the type is right in 189 ([sample](warehouse/checks/names_sample.csv)).
- **Gaps are marked and never invented** ([ADR 0004](docs/adr/0004-gaps-stay-gaps.md)).
- **A strange day cannot break the page.** The export checks the new files against the live ones and refuses a jump that makes no sense.
- **No server.** Some 230 KB open the page. The names arrive when somebody opens the search, and the prices 48 products at a time, when they are about to be seen. The browser does the sums.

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

Only large retailers report: no corner shops, butchers or markets. Discounts from banks are not in the data. Meat, bread and cheese by weight stay out, because each shop has its own codes for them. A product that a single company sells stays out too. Before December 2026 there is one day a week at best, and none from April to June 2026 in the public copies we know. This is not the official price index.

The cart that opens the page was chosen by hand, and changed once after its results were known, because in Greater Buenos Aires the first one could only be compared on 10 of its 14 products and in 8 of 10 shops. The first one rose from 60% to 71% there, and this one from 64% to 79%. Your own cart will give another number: that is what the page is for.

## Others who did it first

- [catdevnull](https://github.com/catdevnull/sepa-precios-metadata/blob/main/index.md) has saved the source since 2024 and keeps it public. Without those copies this project would start in December 2026.
- [precios_sepa](https://github.com/RodrigoSchmitz1/precios_sepa) builds price indices from the same data, also with dbt, and is live.
- [Índice Changuito](https://github.com/enri-escaray/indice-changuito) follows a basket over time.

What this one brings: a receipt that is the chart, a published check of each product against INDEC, with its failures, and your cart priced in every branch.

## Credits

Prices: [SEPA, Precios Claros](https://datos.produccion.gob.ar/dataset/sepa-precios), Government of Argentina, CC BY 4.0. Official averages: [INDEC](https://www.indec.gob.ar/). Towns: [Georef](https://www.argentina.gob.ar/georef). Outline: [Natural Earth](https://www.naturalearthdata.com/), public domain. Type: [Archivo](https://github.com/Omnibus-Type/Archivo), OFL.

## How it was built

With [Claude Code](https://claude.com/claude-code), one stage at a time. Every agent reads the same [instructions](AGENTS.md), each stage has its [prompt](prompts/README.md), and each decision is [written down](docs/adr/README.md) with what was discarded. One command, `node check.mjs`, runs every check here and in CI. The files with results are [closed](.claude/settings.json) to edits by hand, and [a reviewer](.claude/agents/reviewer.md) that did not write the change looks for the mistakes this project is prone to.

The history was rewritten once, just before it was published, to change the author's address and the licence file. Dates, code and messages are the originals, and the commit numbers that the documents quote were updated.

## License

Copyright © 2026 Tomás Vicente. You may read and run this code for noncommercial purposes. Changing it, copying it into another project or distributing it needs my written permission: [PolyForm Strict 1.0.0](LICENSE). The source is public, but this is not open source.

What comes from others keeps its own licence: [NOTICE.md](NOTICE.md).
