# 0007. The page shows baskets and no price index

**Status:** accepted, 2026-12-23

## Context

The first plan was to publish a daily index next to the official one. We built it twice and compared it with INDEC under rules written beforehand. It misses the monthly change of packaged food by more than repeating last month's official figure does. The same data, one product at a time, does agree with INDEC. The numbers are in [EVALUATION.md](../EVALUATION.md).

## Decision

The page shows products, shops and baskets, and says in plain words that it cannot measure inflation. The index stays in the repository with its failure.

## Alternatives

- **Publish it with a warning:** people read the number and skip the warning.
- **Keep changing the method until it wins:** after looking at the errors of these months, any improvement on them proves nothing. The clean test starts in December 2026, with estimates committed before INDEC publishes.

## Consequences

The project loses its most quotable number and keeps the ones that hold.
