# When something breaks

Two programs run every day. The **collector** saves the prices at 19:00 as a Windows task. The **daily run** builds the models and the files of the page at 20:30, in Dagster. They do not know each other, so a broken model never costs a day of prices.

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
| `Refused: … moved +34%` | A shop's prices jumped between two exports, or branches vanished | Look at that shop in the source. If the change is real, delete `web/public/data` and export again |
| `ValidationError` in the export | A file does not follow its contract | The message names the field. The live files were not touched |
| A shop shows an old date | It stopped reporting | Nothing. The receipt prints the date, and the shop leaves by itself when it has no price in the last week of the month |
| The database is damaged | A power cut while writing | Delete `data/ticket.duckdb` and run `dbt build --full-refresh`. `data/raw` is the only thing that cannot be rebuilt |

**Copy `data/raw` somewhere else.** It is the one part of the project that nobody can download again.
