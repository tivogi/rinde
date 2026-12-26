# Design

**Idea: the receipt that stretches.** It speaks the language of an Argentine supermarket: the yellow offer poster, the blue shelf rail, red prices, thermal paper. No dashboard and no tiles with percentages.

## What people should feel

Recognition first ("I buy that"), then surprise at how much of each receipt is red.

## Signature

The same groceries hang from one rail, a receipt per supermarket. **One pixel is the same money in all of them.** The letters stretch to fill the height of their line, so the coffee shouts and the mayonnaise whispers. The white part is what each product cost at the start. The red part, below, is what each product added since, so whoever looks for the culprit finds the coffee at the top of the red. Push the cart through the months and they grow at their own pace, on one scale, so nothing has to be read to compare them.

In each part the largest line goes first, in the same order in every shop. The letters shrink on the way down, like an eye chart. Lines too low to read join in one at the foot ("7 more"), with their sum.

**The sentence compares like with like.** Its two ranges are over the shops that already had prices at the start. One that came later hangs from the rail all white, without a percentage, and a second sentence says so.

## Tokens

`design/tokens.css` holds them. Contrast was measured on the page.

| Name | Value | Meaning |
|---|---|---|
| Offer | `#FFD60A` | The poster, what is in the cart, and a cheap branch on the map |
| Blue | `#14307A` | The shop: rail, titles, controls, map |
| Red | `#D4142A` | Only what was added. No button, no price, no border |
| Paper | `#F4F6F8` | The shelf and the evidence |

Red on yellow has a contrast of 3.8, so it is only used at large sizes. White on red has 5.3.

**Type.** Archivo, drawn by the Argentine foundry Omnibus-Type. One family from 62% to 100% of its width: very condensed for prices and titles, as on real shelf cards, and normal to read.

## Layout

1. **The poster.** The question, one sentence that answers it, the receipts.
2. **Your cart.** The shelf on the left, the long receipt with every detail on the right.
3. **The map.** Bright yellow is cheap and dear sinks into the blue, with pesos at both ends of the scale. No red here: red means a rise. The list has one branch per chain. Those with the whole cart go first, and the estimates after them, marked.
4. **The evidence.** The rise of 35 products, ours next to INDEC's, and what did not work, said as clearly as what did.
5. **Fine print**, as on every offer.

The cart stays at the bottom while prices are in view, on a road with the real dates: the three months without data are a hole in it. Any point of the road answers with the nearest day. On a low screen the cart goes under the receipts instead of over them.

On a phone the receipts scroll sideways, the long receipt comes before the shelf, and the shelf shows eight products until somebody asks for all. The sizes that change the layout are measured in letters and not in pixels, so whoever doubles the letters gets the layout of a small screen. The room of every sentence is kept, so the receipts do not jump from one month to another.

The bar codes are real: they encode the number of each product. The unit price sits under the price because Argentine rules ask shops to show it.

## The shelf with thousands of products

The shelf looks the same with 118 products as with 18,000. It opens on the first ones, and the rest arrive when somebody touches the search, an aisle or "show more".

- **Search.** It answers to the beginning of a word, without accents, with a wrong letter, to two words written as one ("cocacola"), to a size and to a bar code. When it guesses, it says so. What more supermarkets sell goes first.
- **Aisles and types.** Eleven aisles, and inside each one a list of types with how many products it has. No tree and no filters on the side.
- **A card always says where its price is from.** It is the supermarket of the receipt. If that one does not list the product, the cheapest that does, by its name.
- **Holes are said, not hidden.** With any cart, the page says how many products it compares, which ones it leaves out and why, and under "what each supermarket is missing", the list of each one. If a product is newer than the first month, it offers the month from which everything can be compared.

## Motion

| What moves | Why | How |
|---|---|---|
| Height of each line, and its letters | It is the data | CSS spring of 420 ms, sampled in `linear()`. One overshoot of 4% |
| The months on arrival | They explain the growth once | One every 105 ms. Any input ends it on the last month |
| Cart | Answers your hand | 280 ms |
| Price on a card | It changed, like a flap on a shelf | 220 ms |
| Map | Shows where the new view is | 700 ms, with the scale moving evenly to the eye |

No motion library. The first sketch used `anime.js`; with the heights in CSS there was nothing left for it to do. **Reduced motion:** everything changes at once and the months do not play by themselves.

## States

Loading, no connection with a way to try again, a region that did not load (the page stays as it was), empty cart, a region where nothing can be compared, a shop that was not reporting yet, a product a shop does not list, a borrowed price (`≈`), nothing moved, fewer than 60% of the basket in a branch (an empty dot), an unknown town. Of the search: names on their way, nothing found, found only in another region, a guess, a full cart (60 products), a file that did not load, and a link with a product that is no longer compared.

## References

| Reference | What we took | What we left |
|---|---|---|
| Offer posters and shelf cards in Argentine supermarkets | Yellow, huge condensed price, small unit price | Logos and invented offers |
| Thermal receipts | Clipped capital labels, dashed lines, torn edge | Grey, hard-to-read print |
| The very long pharmacy receipt | Length by itself is a joke everybody gets | Making it long for no reason: here length is data |
| Eye charts | Letters that shrink line by line | |

## Do not

Rounded cards with shadows, line charts as the main view, red and green for up and down, flags, or a big percentage without the basket next to it.

## Addresses to try

`?l=en` language, `?r=patagonia` region, `?m=2025-06` month, `?from=2025-12` first date, `?p=1` with offers, `?still` without the opening.

`design/key-screen.html` is the first sketch, from when the project had one week of data and was called Changuito. After that, and until it could compare thousands of products, its name was Ticket Largo.
