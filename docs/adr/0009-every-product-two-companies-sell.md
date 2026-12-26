# 0009. Every product that two companies sell

**Status:** accepted, 2026-12-25. It replaces the last line of [0008](0008-small-files-no-server.md).

## Context

The page compared 118 products chosen by hand. The source has some 60,000 bar codes a day in Greater Buenos Aires alone, and whoever opens the page looks for what they buy.

## Decision

**A product is in the catalogue when two different companies sell it in the same region in the last month.** Companies and not shops: Vea, Disco and Jumbo belong to one, share their own brands and often their prices, so three of them agreeing proves nothing. The 118 stay as the first load and as the cart that opens the page.

These rules leave a product or a price out. None of them corrects anything:

| Rule | Why |
|---|---|
| Only two companies sell it, and one asks more than three times what the other one does (`same_thing`) | One sells the can and the other one the pack, or somebody typed it wrong. Nobody can tell which, so the product leaves |
| More companies sell it, and one price is that far from the middle one that month | Another unit, or a lost zero. Only that price leaves |
| A price is more than five times away from the product's own usual price, over all the months (`ever_same`) | The same |
| No rule in `rules/types.csv` knows what the thing is | The chains cut it to twenty letters. "OLIVIT OLV CLA" helps nobody |
| The code was printed in the shop | Meat, bread and cheese by weight: each shop has its own numbers |

**Names come from written rules and not from a model.** Every chain writes each product in its own way: `JABON LIQ CUIDADO RECONF DOVE REP X 220 CC`. The rules complete the words that are cut, first with a list and then with what another chain writes for the same code, take the brand, the size and the pack out, put the accents back, and choose the description that reads best. The brand, the size and the type go by vote. The same input always gives the same name, and a mistake is a line in a table that anybody can fix.

**The page loads them in pieces.** The names travel when somebody opens the search. The prices travel 48 products at a time, for one region, when they are about to be seen ([packed.md](../../contracts/packed.md)). Every file carries the same number, so a page that stayed open does not mix two days.

## Alternatives

- **Everything that two shops sell:** half as many products again, most of them store brands compared with themselves.
- **Three companies or more:** safer, and it leaves out regions where only three chains report.
- **Matching products by their words or with a model:** it would join the 900 ml bottle with the 1 L one sooner or later. The bar code never does.
- **A search service:** a server, and every word people type would leave their computer.

## Consequences

Most carts now have holes. So the page says how many of the products it compares, which ones it leaves out and why, and what each supermarket is missing. A hole is still never filled ([0004](0004-gaps-stay-gaps.md)).

A product that is new since August 2024 cannot be compared with that month. The page offers the first month from which it can.

English readers see the Spanish name that is on the pack, with its type in English.
