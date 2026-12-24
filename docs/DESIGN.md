# Design

**Idea: the receipt that stretches.** It speaks the language of an Argentine supermarket: the yellow offer poster, the blue shelf rail, red prices, thermal paper. No dashboard and no tiles with percentages.

## What people should feel

Recognition first ("I buy that"), then surprise at how much of each receipt is red.

## Signature

The same groceries hang from one rail, a receipt per supermarket. **One pixel is the same money in all of them.** The letters stretch to fill the height of their line, so the coffee shouts and the mayonnaise whispers. The white part is what it cost at the start. The red part was added since. Push the cart through the months and they grow at their own pace, on one scale, so nothing has to be read to compare them.

The dearest line goes first in every shop. The letters shrink on the way down, like an eye chart.

## Tokens

`design/tokens.css` holds them. Contrast was measured on the page.

| Name | Value | Meaning |
|---|---|---|
| Offer | `#FFD60A` | The poster, what is in the cart, and a cheap branch on the map |
| Blue | `#14307A` | The shop: rail, titles, controls, map |
| Red | `#D4142A` | Only what was added, and the price on an offer card |
| Paper | `#F4F6F8` | The shelf and the evidence |

Red on yellow has a contrast of 3.8, so it is only used at large sizes. White on red has 5.3.

**Type.** Archivo, drawn by the Argentine foundry Omnibus-Type. One family from 62% to 100% of its width: very condensed for prices and titles, as on real shelf cards, and normal to read.

## Layout

1. **The poster.** The question, one sentence that answers it, the receipts.
2. **Your cart.** The shelf on the left, the long receipt with every detail on the right.
3. **The map.** Bright yellow is cheap and dear sinks into the blue. No red here: red means a rise.
4. **The evidence.** The rise of 35 products, ours next to INDEC's, and what did not work.
5. **Fine print**, as on every offer.

The cart stays at the bottom while prices are in view. On a phone the receipts scroll sideways and the long receipt comes before the shelf.

The bar codes are real: they encode the number of each product. The unit price sits under the price because Argentine rules ask shops to show it.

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

Loading, no connection with a way to try again, empty cart, a region where nothing can be compared, a shop that was not reporting yet, a product a shop does not list, a borrowed price (`≈`), nothing moved, fewer than 60% of the basket in a branch (an empty dot), an unknown town.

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

`design/key-screen.html` is the first sketch, from when the project had one week of data and was called Changuito.
