# Is it right?

Written by `ticket evaluate`. The rules were fixed first, in [EVALUATION-PROTOCOL.md](EVALUATION-PROTOCOL.md).

## In short

- **The price of one product is close to the official one.** Over 35 goods whose average price INDEC publishes for Greater Buenos Aires, the median gap is **4.5%**. 25 of 35 are within 10%.
- **How much one product rose is measured better than by two rules that need no shelf data.** The three-month change misses by 2.56 (2.27–2.85) points. Assuming that everything rises alike misses by 3.35 (2.81–4.04), and repeating the last change by 3.87 (3.34–4.48).
- **As a national index it loses to the simplest rival.** It misses the monthly change of packaged food by 0.38 points, and repeating last month's official figure misses by 0.26. The first version was worse: 0.45.

So the application shows products, shops and baskets. It does not offer itself as a measure of inflation.

## One product at a time

107 days, 1.3 billion prices, from August 2024. Official prices until 2026-11. Intervals of 95%, redrawing whole goods.

### How far the change is, in points

| Region | Change over | Shelf prices | Everything rises alike | It repeats | Rows | Goods |
|---|---|---:|---:|---:|---:|---:|
| Greater Buenos Aires | one month | 1.67 (1.50–1.84) | 1.60 (1.46–1.75) | 2.05 (1.87–2.23) | 735 | 35 |
| Greater Buenos Aires | three months | 2.56 (2.27–2.85) | 3.35 (2.81–4.04) | 3.87 (3.34–4.48) | 490 | 35 |
| Greater Buenos Aires | twelve months | 4.82 (3.78–5.97) | 9.30 (7.29–11.48) | 12.15 (8.68–16.40) | 140 | 35 |
| The other five | one month | 1.70 (1.45–2.07) | 1.67 (1.41–2.03) | 1.70 (1.58–1.83) | 1024 | 10 |
| The other five | three months | 2.57 (2.17–3.10) | 4.31 (3.12–5.94) | 3.43 (2.84–4.40) | 681 | 10 |
| The other five | twelve months | 5.82 (4.71–6.91) | 11.40 (7.99–15.37) | 17.09 (11.07–23.77) | 199 | 10 |

Over a single month the shelf does not beat the assumption that everything rises alike (1.67 against 1.60): the change of one month is small next to the noise of both sides. From three months on it wins.

Apart from the rise all goods share, the correlation with INDEC in Greater Buenos Aires is 0.51 over one month, 0.76 over three months, 0.84 over twelve months.

### Every good

Change between 2024-09 and 2026-11. The miss is 7.4 points on average and the correlation is 0.95. This table was not in the protocol: it is here to be read, not as a headline.

| Good | Our price against the official one | Rise, ours | Rise, official |
|---|---:|---:|---:|
| Sunflower oil | -2% | 135% | 135% |
| Frozen hamburgers | +13% | 135% | 128% |
| Ground coffee | +0% | 108% | 111% |
| Vienna sausages | -0% | 88% | 89% |
| Bar soap | +6% | 72% | 88% |
| Cola soft drink | +1% | 110% | 88% |
| Deodorant | +13% | 70% | 87% |
| Washing powder | -4% | 68% | 82% |
| Still water | +31% | 79% | 76% |
| Beer | +8% | 81% | 72% |
| Flan powder | +1% | 82% | 70% |
| Laundry bar | -8% | 61% | 67% |
| Shampoo | +17% | 67% | 67% |
| Sweet biscuits | +12% | 60% | 64% |
| Fresh whole milk | -6% | 56% | 59% |
| Powdered milk | -17% | 50% | 59% |
| Dulce de leche | +1% | 58% | 58% |
| Water crackers | +4% | 50% | 57% |
| Set yogurt | -2% | 79% | 56% |
| Dish soap | -7% | 67% | 55% |
| Butter | -2% | 56% | 50% |
| Cotton wool | +8% | 52% | 49% |
| Sugar | -3% | 35% | 46% |
| Eggs | +20% | 48% | 46% |
| Fine salt | +1% | 42% | 44% |
| Canned tomatoes | +10% | 27% | 42% |
| Bleach | +2% | 45% | 40% |
| Wheat flour | -1% | 46% | 38% |
| Canned peas | -12% | 33% | 35% |
| Sliced bread | -0% | 48% | 33% |
| Short pasta | -4% | 41% | 31% |
| Nappies | +40% | 33% | 31% |
| Yerba mate | -4% | 28% | 26% |
| Table wine | +8% | 14% | 13% |
| White rice | +0% | -3% | -8% |

The large gaps in price are different things under one name. INDEC follows one kind of nappy and one kind of water, and the shelf has them all.

## The whole of packaged food

Six classes, 52% of what INDEC counts as food and drink. 23 changes from 2024-10 to 2026-11.

| Series | Mean miss, points | Bias | Largest | Correlation | Without the gap month | Adds up to |
|---|---:|---:|---:|---:|---:|---:|
| First version, the headline of the protocol | 0.45 (0.27–0.67) | -0.30 | 1.63 | 0.94 | 0.10 | 53.3% |
| First, with shelf promotions | 0.44 (0.27–0.66) | -0.30 | 1.60 | 0.94 | 0.09 | 53.3% |
| First, half of the month | 0.65 (0.41–0.95) | -0.56 | 2.61 | 0.90 | -0.30 | 44.6% |
| First, retailers by branches | 0.40 (0.28–0.55) | -0.11 | 1.09 | 0.95 | 0.21 | 60.1% |
| First, plain matched products | 0.41 (0.23–0.64) | -0.39 | 1.41 | 0.96 | 0.32 | 50.3% |
| First, with doubtful prices | 0.46 (0.29–0.68) | -0.30 | 1.61 | 0.94 | 0.11 | 53.3% |
| **Second version** | 0.38 (0.28–0.50) | -0.06 | 1.07 | 0.96 | 0.25 | 61.9% |
| Second, with shelf promotions | 0.32 (0.21–0.43) | -0.05 | 0.92 | 0.97 | 0.27 | 62.1% |
| Second, half of the month | 0.54 (0.34–0.79) | -0.51 | 1.92 | 0.95 | 0.08 | 46.2% |
| Rival: repeat last month | 0.26 (0.17–0.38) | +0.01 | 0.85 | 0.98 | 0.58 | 64.6% |
| Rival: mean of the last three | 0.32 (0.23–0.43) | +0.12 | 1.08 | 0.97 | 0.42 | 68.6% |

INDEC adds up to 64.0%.

**How to read it.**

- The second version was designed after seeing the errors of the first one over these same months, so its error here is not a clean test. The clean test starts in December 2026.
- The high correlations come from one point: July 2026 is compared with March, because the archive has no days between. The column without that month is the honest one, and it is low.
- INDEC moves little from one month to the next, so repeating its last figure is hard to beat. Supermarkets are also only part of where people buy.

| Class | First: miss | Second: miss | Second adds up to | INDEC adds up to |
|---|---:|---:|---:|---:|
| Bread and cereals | 0.47 | 0.52 | 55% | 62% |
| Milk, dairy and eggs | 0.81 | 0.63 | 66% | 54% |
| Oils and fats | 1.33 | 1.02 | 58% | 89% |
| Sugar and sweets | 0.71 | 0.61 | 74% | 74% |
| Coffee, tea, yerba and cocoa | 0.89 | 0.76 | 47% | 54% |
| Water, soft drinks and juice | 0.52 | 0.33 | 75% | 78% |

Oils stay the worst class. Most barcodes of oil are olive oil, and people buy sunflower oil. Without sales, no weight fixes that.

| Month | INDEC | First version | Second version |
|---|---:|---:|---:|
| 2024-10 | 2.41% | 1.81% (1.4 to 2.3) | 2.23% (2.0 to 2.4) |
| 2024-11 | 2.42% | 2.45% (1.9 to 2.9) | 2.78% (2.5 to 3.2) |
| 2024-12 | 2.03% | 1.69% (1.4 to 2.0) | 1.88% (1.7 to 2.1) |
| 2025-01 | 1.82% | 1.50% (1.0 to 2.0) | 1.46% (1.3 to 1.7) |
| 2025-02 | 1.84% | 1.74% (1.4 to 2.1) | 1.41% (1.2 to 1.6) |
| 2025-03 | 1.98% | 0.92% (0.5 to 1.4) | 1.13% (1.0 to 1.4) |
| 2025-04 | 2.83% | 1.21% (0.9 to 1.5) | 1.76% (1.5 to 1.9) |
| 2025-05 | 2.23% | 1.58% (1.3 to 1.9) | 2.04% (1.9 to 2.3) |
| 2025-06 | 1.78% | 1.79% (1.3 to 2.3) | 2.04% (1.8 to 2.4) |
| 2025-07 | 1.20% | 1.20% (0.6 to 1.9) | 1.78% (1.6 to 1.9) |
| 2025-08 | 1.56% | 1.43% (1.2 to 1.9) | 1.46% (1.3 to 1.6) |
| 2025-09 | 1.64% | 1.29% (0.5 to 2.0) | 1.67% (1.4 to 2.0) |
| 2025-10 | 1.85% | 1.42% (0.9 to 2.1) | 2.47% (2.2 to 2.6) |
| 2025-11 | 1.46% | 1.66% (1.3 to 2.1) | 1.83% (1.7 to 2.0) |
| 2025-12 | 1.75% | 2.09% (1.5 to 2.8) | 2.04% (1.9 to 2.2) |
| 2026-01 | 1.75% | 1.28% (1.0 to 1.7) | 1.55% (1.4 to 1.7) |
| 2026-02 | 2.01% | 1.81% (1.3 to 2.5) | 1.56% (1.4 to 1.7) |
| 2026-03 | 1.98% | 1.12% (0.9 to 1.5) | 1.51% (1.3 to 1.7) |
| 2026-07 since 2026-03 | 9.20% | 8.01% (7.4 to 8.8) | 8.67% (8.4 to 9.1) |
| 2026-08 | 1.72% | 2.52% (2.0 to 3.2) | 1.78% (1.6 to 1.9) |
| 2026-09 | 1.56% | 1.32% (1.1 to 1.6) | 1.88% (1.5 to 2.1) |
| 2026-10 | 1.62% | 1.75% (1.5 to 2.0) | 2.02% (1.8 to 2.2) |
| 2026-11 | 1.60% | 1.75% (1.4 to 2.1) | 1.98% (1.8 to 2.1) |

The interval of each month comes from redrawing retailers and products. It says how much our own number would move with other shops, not how far INDEC is.

## What could still be wrong

- **The class of a product** is read from its name. On 300 products drawn at random after the last change of the rules, 282 were right (94%).
- **The weights of INDEC** are recovered from its own series. The rebuilt food index is never more than 0.53% away from the published one.
- **One day a week** was recovered before December 2026. January 2025 has two days.
- **Only what large retailers declare.** Neither INDEC nor we know if the till charges it.
- **Fresh food is out.** Meat, fruit, vegetables and cheese by weight have no common code.
