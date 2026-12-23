# 02. Clean tables

**Read first:** `CLAUDE.md`, `docs/ARCHITECTURE.md` ("Data, as it really comes"), ADR 0002, and two days in `data/raw` including `rejected.txt` and the manifest.

**First, look.** Before writing models, answer with queries: which columns are empty, which units appear, which keys repeat, and how the three tables join. Write what you find in `docs/DATA-NOTES.md`.

**Build** in `warehouse/`, with dbt and DuckDB:

1. One staging model per table, read directly from Parquet by date.
2. The branches that arrive with line breaks inside, rebuilt from `rejected.txt`. Check them against the number of branches that appear in prices.
3. Net content and unit parsed from the description and the reported fields, with a column that says which rule was used. Unknown stays unknown.
4. Tests: unique keys, valid references, prices above zero, dates that match the folder, and accepted units.

**Do not:** correct suspicious prices, drop rows without counting them, or write to `data/raw`.

**Done when:** `dbt build` passes for all stored days in a few minutes on this computer, row counts match the manifests or the difference is explained, and you show twenty random products with their computed unit price for me to check.
