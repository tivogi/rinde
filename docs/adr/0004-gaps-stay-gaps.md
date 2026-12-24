# 0004. A gap stays a gap in the data, and is marked on the page

**Status:** accepted, 2026-12-23. The rule for the page was added the same day.

## Context

Some retailers skip days, and most products are missing in some month. Three months of 2026 are in none of the public copies we know.

## Decision

The models never fill anything. The files of the page carry `null` where a shop did not report.

The page needs a rule to add a receipt whose line is missing one month. It uses the last price that shop had reported, marks it with `≈`, and says so in the line. For the first date it accepts one of the next two months, also marked. That can only make the rise look smaller. The last month is never borrowed: without a price that month, the product leaves the comparison.

The three months without data are a hole in the timeline.

## Alternatives

- **Drop the line that month:** the receipt would shrink without any price having changed.
- **Interpolate:** it invents prices nobody charged.
- **Borrow without saying so:** it looks tidy, and it hides the days on which prices may have changed.

## Consequences

A few lines carry a mark. A test checks that no price ever comes from the future, except the marked first one.
