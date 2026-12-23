# Design

**Idea: the receipt that stretches.** It speaks the language of an Argentine supermarket: yellow offer cards, a blue rail, red prices, thermal paper. No dashboard, no tiles with percentages.

## What people should feel

Recognition first ("I buy that"), then surprise when their own receipt starts to grow.

## Signature

Each line of the receipt gets **taller** with its price rise. You push a trolley through the days of the week and watch which products stretch. One percent already shows; twenty-five percent shouts. The total length is the increase.

## Tokens

`design/tokens.css` holds them. Contrast was measured on the page.

| Name | Value | Meaning |
|---|---|---|
| Offer | `#FFD60A` | The shelf card, nothing else |
| Blue | `#14307A` | The shop: rail, titles, controls |
| Red | `#D4142A` | Price on the shelf, and what went up |
| Paper | `#F4F6F8` | Receipt and background |

Red on yellow has a contrast of 3.8, so it is only used at large sizes.

**Type.** Archivo, drawn by the Argentine foundry Omnibus-Type, very condensed for prices as on real shelf cards.

## Layout

Shelf on the left, receipt on the right, trolley below. Touch a card and it joins or leaves the receipt. On a phone the receipt comes first.

The bar codes are real: they encode the number of each product. The unit price sits under the price because Argentine rules ask shops to show it.

## Motion

| What moves | Why | How |
|---|---|---|
| Height of each line | It is the data | `anime.js` spring of 620 ms; each line starts 14 ms after the one above, as if printed |
| A product that joins the receipt | Answers your touch | 380 ms, slowing down |
| Trolley | Answers your hand | Follows the pointer and stops at each day |

`anime.js` 5.1.0, MIT, 18.7 KB compressed. **Reduced motion:** the lines change height at once.

## States

First visit with a ready basket, empty basket, product missing that day (dotted line, no price), shop with incomplete data, loading, data unavailable.

## References

| Reference | What we took | What we left |
|---|---|---|
| Shelf cards in Argentine supermarkets | Yellow, huge condensed price, small unit price | Logos and invented offers |
| Thermal receipts | Dashed lines, aligned prices, torn edge | Grey, hard-to-read print |
| The very long pharmacy receipt | Length by itself is a joke everybody gets | Making it long for no reason: here length is data |
| Price rail on the shelf edge | It orders the products without boxes | |

## Do not

Rounded cards with shadows, line charts as the main view, red and green for up and down, flags, or a big percentage without the basket next to it.

Open `design/key-screen.html` to see it move. `?d=0` to `?d=6` choose the day, `?s=` the shop, `?l=en` switches language, `?still` skips the movement.
