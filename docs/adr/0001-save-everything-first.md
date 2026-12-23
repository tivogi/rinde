# 0001. Save the source as text before understanding it

**Status:** accepted, 2026-12-23

## Context

Each daily file disappears after a week. The format has surprises that only show up while working with it.

## Decision

The collector stores every column as text in Parquet, one folder per day, with a manifest of counts and rejected lines. Types, units and repairs belong to later layers.

## Alternatives

- **Clean while downloading:** a mistake in a rule would destroy data that cannot be downloaded again.
- **Keep the original ZIP:** about three times larger, and slow to query.

## Consequences

Later layers must convert types every time, which DuckDB does quickly. Any interpretation error can be fixed from the start of the history.
