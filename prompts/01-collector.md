# 01. A collector that loses nothing

**Read first:** `CLAUDE.md`, `docs/ARCHITECTURE.md` ("Why the collector came first"), ADR 0001.

**Context:** the dataset `sepa-precios` in `datos.produccion.gob.ar` has one ZIP per weekday, replaced every week. Each ZIP holds one ZIP per retailer, with three text files separated by `|`.

**Build** in `collector/`, with Python 3.12 and uv:

1. Read the catalogue and find which published days are not stored.
2. Download the oldest first, resuming cuts, checking the size, with three spaced retries.
3. Convert to one Parquet file per table, all text. Remove byte marks and footers. Lines with the wrong number of fields go to `rejected.txt`.
4. Check rows in against rows out, write a manifest, and replace the folder in one step.
5. A lock, a free space limit, a rotating log, and a daily task for Windows with a way to remove it.

**Tests:** a full small day, the same day twice, an unreadable retailer, a broken line, a cut download, a second process running, and a corrected file with a new date.

**Do not:** interpret prices, delete a downloaded file before its conversion was checked, or stop all days because one failed.

**Done when:** seven real days are stored, a second run does nothing, and the scheduled task ran once.
