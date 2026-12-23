# Changuito

How much did your own shopping go up? Fill the trolley, push it through the week, and watch your receipt stretch.

![A receipt from Carrefour: the lines of the products that went up are taller and red](docs/img/key-screen.png)

> **Status:** the collector is finished and saves prices every day. The design of the main screen is finished and uses real prices from 17 to 23 December 2026. Models, map and web version are next.

## The problem behind it

Argentina publishes every price of its large supermarkets, every day: about fourteen million rows. But each file is overwritten a week later. There is no history unless somebody saves it, so that is where this project started.

## What makes the number honest

- **Same product, same branch, two dates.** A cheaper brand that ran out does not look like inflation.
- **Gaps stay gaps.** Some chains skip days. Nothing is filled in.
- **Unit prices are computed again,** because shops report them in at least five different ways.
- **It is not the official index,** and the page says so.

## How it works

```mermaid
flowchart LR
  A[Official daily files] --> B[Collector]
  B --> C[(Parquet by date)]
  C --> D[DuckDB and dbt]
  D --> E[Small JSON files]
  E --> F[Static site]
```

Details in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), visual decisions in [docs/DESIGN.md](docs/DESIGN.md), and the reasons in [docs/adr](docs/adr/README.md).

## Run the collector

You need [uv](https://docs.astral.sh/uv/). Each day downloads about 330 MB and takes about 110 MB once stored.

```
cd collector
uv sync
uv run pytest
uv run python -m collector --limit 1
```

On Windows, `schedule.ps1` creates a daily task and `schedule.ps1 -Remove` deletes it. To see the screen, open `design/key-screen.html` in a browser.

## Limits

Only large retailers report. Bank discounts are not included. History starts on 17 December 2026.

## Credits

Prices: [SEPA, Precios Claros](https://datos.produccion.gob.ar/dataset/sepa-precios), Government of Argentina, CC BY 4.0. Motion: [anime.js](https://github.com/juliangarnier/anime) (MIT). Type: [Archivo](https://github.com/Omnibus-Type/Archivo) (OFL).

Built with [Claude Code](https://claude.com/claude-code). The prompts for each stage are in [prompts](prompts/README.md).
