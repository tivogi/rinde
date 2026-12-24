# 0003. Compare the same bar codes, in the same quantities

**Status:** accepted, 2026-12-23. Rewritten the same day, when the comparison between shops was added.

## Context

The average price of a category can rise because everything costs more, or because the cheap brand was missing that day. Shops also list different products. A receipt that is shorter only because two lines are missing would win the ranking.

## Decision

A receipt adds fixed quantities of fixed bar codes. Both dates cover the same lines.

Between shops, the page looks for the largest complete table of shops by products: every shop left in it lists every product left in it. It tries every group of shops, up to ten, which takes under a millisecond. What stays out is named on the page.

The sentence at the top gives two ranges, before and now, **over the same shops**. A shop that was not reporting at the start is named apart. The first version put it in the second range only, so the cheapest shop of today looked like a fall in prices that never happened.

## Alternatives

- **Add whatever each shop lists:** the shop with most holes looks the cheapest.
- **Fill a hole with the average of the other shops:** it invents a price nobody asked.
- **Average price per category:** it moves when the assortment moves.

## Consequences

The basket that opens the page was changed once, on 23 December 2026, with its results already known: only 10 of the 14 products of the first one were listed in enough shops of Greater Buenos Aires. That first one rose between 60% and 71% there, and the present one between 64% and 79%. The README says so.

An unusual basket can leave a shop out, and the page says which one and why. Products without a manufacturer's bar code, such as meat, fruit and bread by weight, cannot be compared.
