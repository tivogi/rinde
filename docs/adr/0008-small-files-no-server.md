# 0008. Small files and no server

**Status:** accepted, 2026-12-23

## Context

The page should cost nothing to run and still answer for any basket, in any of 2,500 branches.

## Decision

`ticket export` writes one JSON file per region, a catalogue, the evidence, and one binary table with the price of every product in every branch: two bytes per price, 69 KB compressed. The browser adds the basket. The map loads when the reader gets near it.

Each file has a JSON Schema in `contracts/`. The export validates before writing, compares with the files that are live, and leaves those in place if something moved too much.

## Alternatives

- **An API over DuckDB:** a server to pay for and watch, to do sums a phone does in ten milliseconds.
- **DuckDB in the browser:** several megabytes of engine for three additions.

## Consequences

The catalogue was fixed: 118 products chosen by hand. [0009](0009-every-product-two-companies-sell.md) changed that.
