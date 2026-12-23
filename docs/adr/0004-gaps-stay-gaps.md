# 0004. A missing day stays missing

**Status:** accepted, 2026-12-23

## Context

Some retailers skip days. One was missing in the first week.

## Decision

Nothing is filled. The data marks the gap, the receipt shows a dotted line, and a comparison that needs that day is not computed.

## Alternatives

- **Repeat the last price:** it looks tidy and hides exactly the day on which prices may have changed.
- **Interpolate:** it invents prices nobody charged.

## Consequences

Some baskets have holes, and the screen has to explain them well.
