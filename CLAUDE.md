# Changuito

How much did your own shopping go up? A receipt whose lines stretch with each price rise, built on Argentina's official daily supermarket prices.

Read `docs/ARCHITECTURE.md` before changing data or models, and `docs/DESIGN.md` before changing anything visible. Decisions live in `docs/adr/`.

## Commands

```
cd collector
uv sync
uv run pytest
uv run ruff check . && uv run ruff format --check .
uv run python -m collector            # archives every missing day, safe to repeat
powershell -ExecutionPolicy Bypass -File schedule.ps1           # Windows, daily at 19:00
powershell -ExecutionPolicy Bypass -File schedule.ps1 -Remove   # removes it
```

## Rules

1. `data/raw` is never edited or deleted by code. The source is overwritten every week, so a lost day cannot be recovered.
2. A gap is shown as a gap. Never fill, interpolate or carry a price to another day.
3. Compare the same product in the same branch on both dates. A change in what is on the shelf is not inflation.
4. Unit prices are computed from net content. The unit price that shops report is not comparable: it comes in at least five formats.
5. It is not the official index, and the site says so next to the number.
6. The site reads small JSON files that follow `contracts/`. It never sees the raw data.
7. One motion engine: `anime.js`. New movement must show data or answer an action.

## Done means

Tests, lint and data tests pass; running twice changes nothing; the numbers on screen were checked by hand against the raw file for one product.

`.claude/skills` holds guidance copied from ECC (see `.claude/THIRD_PARTY.md`). These rules win if they disagree.
