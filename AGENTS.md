# Rinde

The same groceries in every Argentine supermarket, each receipt as long as its price, built on the prices that chains report to the government every day.

Read `docs/ARCHITECTURE.md` before changing data or models, and `docs/DESIGN.md` before changing anything visible. Decisions live in `docs/adr/`. When something breaks, `docs/RUNBOOK.md`.

## Commands

```
cd collector && uv run pytest
uv run python -m collector                    # archives every missing day, safe to repeat

cd warehouse && uv run pytest
uv run dbt build --profiles-dir .             # models and data tests
uv run ticket official                        # what INDEC publishes
uv run ticket evaluate                        # five minutes; writes docs/EVALUATION.md
uv run ticket forecast                        # this month's bet, from day 20. Written once
uv run ticket export                          # the files of the page, checked before replacing the old ones
uv run --group orchestrate dagster dev -m ticket.orchestrate

cd web && npm ci && npm test && npm run build
npm run e2e                                   # needs CHROMIUM=path to a Chromium
```

## Rules

1. `data/raw` is never edited or deleted by code. The source is overwritten every week, so a lost day cannot be recovered.
2. Models never fill a gap. The page may show a shop's last known price, always marked.
3. A receipt compares the same bar codes in the same quantities, on both dates and in every shop.
4. The rules in `docs/EVALUATION-PROTOCOL.md` were written before the results. A change is added at the end, with its reason and what it costs.
5. A file in `forecasts/` is never edited or deleted.
6. No price index on the page. It is not the official one, and it loses to a simple rival.
7. The page reads only files that follow `contracts/`.
8. Red means that a price rose, and nothing else.
9. The name, type and size of a product come from the tables in `warehouse/rules/`. Fix the table, never the result.
10. Numbers in the documents come from `docs/evaluation.json` or from a command written next to them.

## Closed files

`data/raw/**`, `forecasts/**`, `docs/evaluation.json`, `docs/EVALUATION.md`, `web/public/data/**`. The source is erased every week, a forecast is a bet, and commands write the rest, so `.claude/settings.json` refuses edits by hand.

## Done means

`node check.mjs` ends in "Everything passed", and you show its last lines. `node check.mjs collector` runs one part. It is what CI runs. A push to `main` that passes all of it is published at https://tivogi.github.io/rinde/. Tests, lint, types and data tests pass; running twice changes nothing; the page was looked at in 390, 768 and 1440 pixels, in both languages and with letters twice as big.

Before committing, `.claude/agents/reviewer.md` reads the change in a new session: whoever wrote it is the worst judge of it.

`.claude/skills` holds guidance copied from ECC (see `.claude/THIRD_PARTY.md`). These rules win if they disagree.
