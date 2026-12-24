# Prompts

One prompt per stage. Each one works in a new Claude Code session opened in this folder. Finish and commit a stage before starting the next.

| Stage | Result | Status |
|---|---|---|
| [01](01-collector.md) | Daily archive that loses nothing | Done, running |
| [02](02-staging.md) | Clean tables with tests | Done |
| [03](03-measure.md) | Baskets, changes and coverage | Done, with two rounds against INDEC |
| [04](04-daily-run.md) | It runs by itself and warns when it fails | Done. The collector runs by itself. The rest needs Dagster open |
| [05](05-receipt.md) | The screen with real data | Done. After an outside review, the receipts of every shop hang side by side |
| [06](06-map-and-ship.md) | Map, ready to publish | Done, except publishing. Branches instead of provinces, and no map library |

The prompts are kept as they were written. Where the result differs, the reason is in the [decisions](../docs/adr/README.md).
