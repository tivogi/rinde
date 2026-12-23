# 04. It runs by itself

**Read first:** `CLAUDE.md`, `collector/`, `warehouse/`, ADR 0002.

**Build** in `orchestration/`, with Dagster:

1. One asset per layer, partitioned by date: raw, models, export.
2. Recovery of a range of days that can be repeated without duplicating.
3. Checks that stop the export: coverage too low, a jump out of proportion, or fewer rows than the usual range.
4. A daily run after the collector. The collector stays independent: if this layer breaks, the data keeps being saved.
5. A plain report per day: rows, retailers, incomplete days, duration.

**Tests:** repeat a day and compare results byte by byte; damage a copy of a day and check that the export stops and the old files remain.

**Do not:** move the collector inside the orchestrator, or send alerts to outside services without asking me.

**Done when:** a full rebuild from `data/raw` gives the same files, and you wrote what to do in each failure in `docs/RUNBOOK.md`, one page long.
