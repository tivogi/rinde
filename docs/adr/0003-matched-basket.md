# 0003. Compare the same bar codes, in the same quantities

**Status:** accepted, 2026-12-23. Rewritten the same day, when the comparison between shops was added.

## Context

The average price of a category can rise because everything costs more, or because the cheap brand was missing that day. Shops also list different products. A receipt that is shorter only because two lines are missing would win the ranking.

## Decision

A receipt adds fixed quantities of fixed bar codes. Both dates cover the same lines.

Between shops, the page looks for the largest complete table of shops by products: every shop left in it lists every product left in it. It tries every group of shops, up to ten, which takes under a millisecond. What stays out is named on the page.

## Alternatives

- **Add whatever each shop lists:** the shop with most holes looks the cheapest.
- **Fill a hole with the average of the other shops:** it invents a price nobody asked.
- **Average price per category:** it moves when the assortment moves.

## Consequences

An unusual basket can leave a shop out, and the page says which one and why. Products without a manufacturer's bar code, such as meat, fruit and bread by weight, cannot be compared.
