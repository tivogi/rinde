# When something breaks

Two programs, and only one of them runs by itself.

- The **collector** saves the prices every day at 19:00, as a Windows task. If the computer was off, it runs when it is on again.
- The **daily run** builds the models and the files of the page. Dagster starts it at 20:30, but **only while the command below is open**, and nothing opens it. After days without it, one run builds every day it missed, and builds again the days that the source corrected.

They do not know each other, so a broken model never costs a day of prices.

```
cd warehouse
uv run --group orchestrate dagster dev -m ticket.orchestrate
```

Without Dagster, the same steps by hand:

```
uv run dbt build --profiles-dir . --event-time-start 2026-12-23 --event-time-end 2026-12-24
uv run ticket export
```

| What you see | What it means | What to do |
|---|---|---|
| `collector_is_alive` fails | Nothing was saved for more than two days. The source erases each day after a week | Run `uv run python -m collector` in `collector/` today. It brings back up to seven days. Then read `data/collector.log` |
| The collector says there is no space | Less than 50 GB free | Free space. It never deletes a day by itself |
| A data test of dbt fails | The source changed, or a retailer sent something new | The page keeps yesterday's files. The failing rows are in `target/compiled`. Fix the staging model and run again |
| `Refused: … moved +34%` | A shop's prices jumped between two exports, or a shop or many branches vanished | Look at that shop in the source. If the change is real, run `uv run ticket export --accept`. It prints what it lets through |
| `ValidationError` in the export | A file does not follow its contract | The message names the field. The live files were not touched |
| A shop shows an old date | It stopped reporting | For a week, nothing: the page prints the date of its prices. After seven quiet days it leaves the page. If it vanishes sooner, the export refuses, because that is usually our mistake |
| `Refused: the products compared fell from … to …` | A fifth of the catalogue left in one day. Usually a chain did not report | Look at which shop is missing in `mart_coverage`. If the source is right, `--accept` |
| A product has a silly name, or is in the wrong type | A chain writes it in a way no rule knows | Add a line to a table in `warehouse/rules/`, and a case to `tests/test_names.py`. Then export |
| A price looks impossible | It may be true, or another unit | `python checks/published.py` says if it is what the chain reported. `same_thing` and `ever_same` in `dbt_project.yml` set how far is too far |
| The forecast already exists | Each month is written once, from day 20 | Nothing. A forecast that can be edited later proves nothing |
| The database is damaged | A power cut while writing | Delete `data/ticket.duckdb` and run `dbt build --full-refresh`. `data/raw` is the only thing that cannot be rebuilt |
| A full rebuild slows to a crawl | The database reached its memory limit and uses the disk instead. It happened once, with a limit of 5 GB, after sixty days in one process | Stop it. The days already built stay. Go on in pieces: `dbt run -s int_shelf --event-time-start 2025-11-26 --event-time-end 2026-08-20`, and so on. `TICKET_MEMORY` sets the limit, `6GB` if it is not there |

**Copy `data/raw` somewhere else.** It is the one part of the project that nobody can download again.
