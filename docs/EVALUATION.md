# Is it right?

Written by `ticket evaluate`. The rules were fixed first, in [EVALUATION-PROTOCOL.md](EVALUATION-PROTOCOL.md). The mistakes found later are there too, with the results before and after.

## In short

- **Half of the time, our price of one good in one month is within 6.4% of the official one.** INDEC publishes the average price of 35 packaged goods in Greater Buenos Aires. Over 875 pairs of good and month, 66% are within 10%.
- **How much a food rose in three months:** shelf prices miss by 2.65 points; assuming that everything rises alike misses by 3.67 (worse), and that it repeats misses by 4.26 (worse).
- **The same for cleaning, care and alcohol:** shelf prices miss by 2.85 points; assuming that everything rises alike misses by 2.89 (no clear difference), and that it repeats misses by 3.66 (worse).
- **In a single month,** all goods together: shelf prices miss by 1.72 points; assuming that everything rises alike misses by 1.62 (no clear difference), and that it repeats misses by 2.08 (worse).
- **As a national index it loses to the simplest rival.** It misses the monthly change of packaged food by 0.38 points, and repeating last month's official figure misses by 0.26. The first version missed by 0.45.

So the application shows products, shops and baskets. It does not offer itself as a measure of inflation.

## One product at a time

107 days, 1.3 billion prices, from August 2024. Official prices until 2026-11.

### How far the price is

| Gap with the official price | Median | Within 10% |
|---|---:|---:|
| One good in one month, 875 pairs | 6.4% | 66% of the pairs |
| The last month, 2026-11 | 7.7% | 22 of 35 goods |
| The usual gap of each good, over all its months | 5.5% | 25 of 35 goods |

The third row is the measure the protocol named. It is the kindest of the three, because gaps of opposite sign in different months cancel out, so it is not the headline.

### How far the change is, in points

| Goods | Change over | Shelf prices | Everything rises alike | It repeats | Rows | Goods | Months |
|---|---|---:|---:|---:|---:|---:|---:|
| Greater Buenos Aires, all | one month | 1.72 (1.51–1.95) | 1.62 (1.44–1.83) | 2.08 (1.86–2.32) | 805 | 35 | 23 |
| Greater Buenos Aires, all | three months | 2.71 (2.38–3.09) | 3.42 (2.76–4.24) | 4.07 (3.41–4.82) | 665 | 35 | 19 |
| Greater Buenos Aires, all | twelve months | 4.94 (4.02–5.88) | 10.85 (8.51–13.71) | 82.70 (16.52–152.68) | 455 | 35 | 13 |
| Of those, food | one month | 1.67 (1.43–1.98) | 1.65 (1.41–1.91) | 2.08 (1.80–2.37) | 552 | 24 | 23 |
| Of those, food | three months | 2.65 (2.22–3.15) | 3.67 (2.78–4.77) | 4.26 (3.47–5.21) | 456 | 24 | 19 |
| Of those, food | twelve months | 4.90 (3.80–6.19) | 11.86 (8.68–15.66) | 84.49 (20.29–155.11) | 312 | 24 | 13 |
| Of those, cleaning, care and alcohol | one month | 1.81 (1.46–2.23) | 1.54 (1.31–1.80) | 2.08 (1.71–2.51) | 253 | 11 | 23 |
| Of those, cleaning, care and alcohol | three months | 2.85 (2.29–3.58) | 2.89 (2.35–3.56) | 3.66 (2.75–4.79) | 209 | 11 | 19 |
| Of those, cleaning, care and alcohol | twelve months | 5.03 (3.54–6.87) | 8.65 (5.60–11.69) | 78.79 (10.33–151.43) | 143 | 11 | 13 |
| The other five regions | one month | 1.72 (1.43–2.15) | 1.65 (1.34–2.06) | 1.70 (1.49–1.96) | 1122 | 10 | 23 |
| The other five regions | three months | 2.60 (2.12–3.22) | 4.19 (3.02–5.77) | 3.60 (2.93–4.76) | 922 | 10 | 19 |
| The other five regions | twelve months | 5.43 (4.35–6.50) | 15.09 (10.51–21.40) | 70.03 (18.17–134.87) | 630 | 10 | 13 |

In brackets, 95% intervals from drawing goods again and, at the same time, months in runs as long as the change: two changes that share months are nearly the same evidence twice. The twelve-month row has only 13 end months, one after the other, so it is the weakest of the three even where its interval is narrow.

Splitting food from the rest was decided after a reviewer asked where the advantage came from. “Everything rises alike” means the official index of packaged food, which is a natural rival for food and a less natural one for soap.

Apart from the rise all goods share, the correlation with INDEC in Greater Buenos Aires is 0.48 over one month, 0.73 over three months, 0.89 over twelve months.

### Every good

Change between 2024-09 and 2026-11. The miss is 7.3 points on average and the correlation is 0.95. This table was not in the protocol: it is here to be read, not as a headline.

| Good | Our price against the official one, usual month | Rise, ours | Rise, official |
|---|---:|---:|---:|
| Sunflower oil | -2% | 135% | 135% |
| Frozen hamburgers | +13% | 135% | 128% |
| Ground coffee | +0% | 109% | 111% |
| Vienna sausages | -1% | 87% | 89% |
| Bar soap | +6% | 72% | 88% |
| Cola soft drink | +1% | 110% | 88% |
| Deodorant | +13% | 73% | 87% |
| Washing powder | -4% | 69% | 82% |
| Still water | +30% | 79% | 76% |
| Beer | +8% | 81% | 72% |
| Flan powder | +0% | 82% | 70% |
| Laundry bar | -8% | 61% | 67% |
| Shampoo | +17% | 68% | 67% |
| Sweet biscuits | +12% | 58% | 64% |
| Fresh whole milk | -6% | 56% | 59% |
| Powdered milk | -17% | 48% | 59% |
| Dulce de leche | +1% | 58% | 58% |
| Water crackers | +6% | 51% | 57% |
| Set yogurt | -3% | 80% | 56% |
| Dish soap | -7% | 67% | 55% |
| Butter | -2% | 56% | 50% |
| Cotton wool | +7% | 54% | 49% |
| Sugar | -4% | 37% | 46% |
| Eggs | +20% | 45% | 46% |
| Fine salt | +0% | 42% | 44% |
| Canned tomatoes | +10% | 29% | 42% |
| Bleach | +2% | 45% | 40% |
| Wheat flour | -1% | 45% | 38% |
| Canned peas | -13% | 32% | 35% |
| Sliced bread | -2% | 48% | 33% |
| Short pasta | -4% | 41% | 31% |
| Nappies | +45% | 32% | 31% |
| Yerba mate | -5% | 28% | 26% |
| Table wine | +9% | 14% | 13% |
| White rice | +2% | -3% | -8% |

The large gaps in price are different things under one name. INDEC follows one kind of nappy and one kind of water, and the shelf has them all.

## The whole of packaged food

Six classes, 52% of what INDEC counts as food and drink. 23 changes from 2024-10 to 2026-11.

| Series | Mean miss, points | Bias | Largest | Correlation | Without the gap month | Adds up to |
|---|---:|---:|---:|---:|---:|---:|
| First version, the headline of the protocol | 0.45 (0.27–0.67) | -0.30 | 1.64 | 0.94 | 0.10 | 53.2% |
| First, with shelf promotions | 0.44 (0.27–0.66) | -0.30 | 1.61 | 0.94 | 0.08 | 53.2% |
| First, half of the month | 0.66 (0.41–0.95) | -0.57 | 2.62 | 0.90 | -0.30 | 44.4% |
| First, retailers by branches | 0.40 (0.27–0.56) | -0.12 | 1.16 | 0.95 | 0.18 | 59.6% |
| First, plain matched products | 0.41 (0.23–0.65) | -0.39 | 1.43 | 0.96 | 0.31 | 50.2% |
| First, with doubtful prices | 0.46 (0.29–0.68) | -0.31 | 1.62 | 0.94 | 0.11 | 53.1% |
| **Second version** | 0.38 (0.29–0.50) | -0.04 | 1.03 | 0.96 | 0.25 | 62.5% |
| Second, with shelf promotions | 0.32 (0.21–0.44) | -0.04 | 0.94 | 0.96 | 0.26 | 62.5% |
| Second, half of the month | 0.54 (0.33–0.78) | -0.50 | 1.94 | 0.95 | 0.08 | 46.6% |
| Rival: repeat last month | 0.26 (0.17–0.38) | +0.01 | 0.85 | 0.98 | 0.58 | 64.6% |
| Rival: mean of the last three | 0.32 (0.23–0.43) | +0.12 | 1.08 | 0.97 | 0.42 | 68.6% |

INDEC adds up to 64.0%.

**How to read it.**

- The second version was designed after seeing the errors of the first one over these same months, so its error here is not a clean test. The clean test starts in December 2026.
- The high correlations come from one point: July 2026 is compared with March, because the archive has no days between. The column without that month is the honest one, and it is low.
- INDEC moves little from one month to the next, so repeating its last figure is hard to beat. Supermarkets are also only part of where people buy.

| Class | First: miss | Second: miss | Second adds up to | INDEC adds up to |
|---|---:|---:|---:|---:|
| Bread and cereals | 0.48 | 0.52 | 55% | 62% |
| Milk, dairy and eggs | 0.81 | 0.64 | 66% | 54% |
| Oils and fats | 1.33 | 0.93 | 60% | 89% |
| Sugar and sweets | 0.71 | 0.64 | 74% | 74% |
| Coffee, tea, yerba and cocoa | 0.89 | 0.78 | 48% | 54% |
| Water, soft drinks and juice | 0.52 | 0.32 | 76% | 78% |

Oils stay the worst class. Most barcodes of oil are olive oil, and people buy sunflower oil. Without sales, no weight fixes that.

| Month | INDEC | First version | Second version |
|---|---:|---:|---:|
| 2024-10 | 2.41% | 1.81% (1.5 to 2.2) | 2.23% (2.0 to 2.4) |
| 2024-11 | 2.42% | 2.45% (1.9 to 2.9) | 2.83% (2.5 to 3.3) |
| 2024-12 | 2.03% | 1.69% (1.4 to 2.0) | 1.85% (1.7 to 2.1) |
| 2025-01 | 1.82% | 1.50% (0.9 to 2.0) | 1.47% (1.3 to 1.6) |
| 2025-02 | 1.84% | 1.74% (1.3 to 2.2) | 1.41% (1.2 to 1.7) |
| 2025-03 | 1.98% | 0.92% (0.4 to 1.5) | 1.10% (1.0 to 1.3) |
| 2025-04 | 2.83% | 1.19% (0.8 to 1.5) | 1.80% (1.5 to 2.0) |
| 2025-05 | 2.23% | 1.57% (1.3 to 1.9) | 2.08% (1.9 to 2.3) |
| 2025-06 | 1.78% | 1.78% (1.4 to 2.3) | 2.05% (1.9 to 2.3) |
| 2025-07 | 1.20% | 1.19% (0.4 to 1.9) | 1.78% (1.6 to 2.0) |
| 2025-08 | 1.56% | 1.45% (1.2 to 1.8) | 1.49% (1.3 to 1.7) |
| 2025-09 | 1.64% | 1.28% (0.6 to 2.1) | 1.68% (1.4 to 2.0) |
| 2025-10 | 1.85% | 1.41% (0.7 to 2.1) | 2.52% (2.2 to 2.7) |
| 2025-11 | 1.46% | 1.66% (1.3 to 2.0) | 1.81% (1.6 to 2.0) |
| 2025-12 | 1.75% | 2.09% (1.6 to 2.8) | 2.10% (1.9 to 2.3) |
| 2026-01 | 1.75% | 1.27% (0.9 to 1.6) | 1.53% (1.4 to 1.7) |
| 2026-02 | 2.01% | 1.82% (1.3 to 2.4) | 1.53% (1.4 to 1.7) |
| 2026-03 | 1.98% | 1.11% (0.9 to 1.4) | 1.53% (1.3 to 1.6) |
| 2026-07 since 2026-03 | 9.20% | 8.00% (7.2 to 8.9) | 8.79% (8.4 to 9.3) |
| 2026-08 | 1.72% | 2.51% (1.9 to 3.5) | 1.79% (1.6 to 2.0) |
| 2026-09 | 1.56% | 1.32% (1.1 to 1.6) | 1.92% (1.5 to 2.1) |
| 2026-10 | 1.62% | 1.76% (1.5 to 2.1) | 2.04% (1.8 to 2.2) |
| 2026-11 | 1.60% | 1.74% (1.4 to 2.1) | 2.00% (1.8 to 2.1) |

The interval of each month comes from redrawing retailers and products. It says how much our own number would move with other shops, not how far INDEC is: the official figure falls inside it in 7 of 23 months.

## What could still be wrong

- **The class of a product** is read from its name. On 300 products drawn at random after the last change of the rules, 282 were right (94%).
- **The weights of INDEC** are recovered from its own series. The rebuilt food index is never more than 0.53% away from the published one.
- **One day a week** was recovered before December 2026. January 2025 has two days.
- **Only what large retailers declare.** Neither INDEC nor we know if the till charges it.
- **Fresh food is out.** Meat, fruit, vegetables and cheese by weight have no common code.
