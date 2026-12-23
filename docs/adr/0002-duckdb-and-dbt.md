# 0002. DuckDB and dbt on files, without a server

**Status:** accepted, 2026-12-23

## Context

Fourteen million rows a day is too much for a spreadsheet and little for a cluster. One person maintains this, on one computer.

## Decision

Parquet files by date, DuckDB to query them, dbt for models and data tests, and Dagster to run them by day.

## Alternatives

- **Postgres:** a server to run, and slower for this kind of reading.
- **Spark:** made for data that does not fit on one machine. This does.
- **Loose Python scripts:** no order between models, and tests get forgotten.

## Consequences

It costs nothing and runs anywhere. Only one process can write at a time, which is enough here. If the history outgrows one disk, the Parquet files can move to a store without changing the models.
