# How the price index is judged, written before computing it

**Written and committed before any index was compared with the official one.** Later changes are added at the end, with the reason.

## The questions

1. How far is the monthly change of packaged food, measured with public shelf prices, from the one INDEC publishes?
2. How far is it when only the first half of the month is known, about a month before INDEC publishes?
3. How much does the answer change when shelf promotions are counted?

## The official side

INDEC publishes an index for each class of food and each of six regions. Six classes are packaged and carry a barcode: bread and cereals; milk, dairy and eggs; oils and fats; sugar, sweets and chocolate; coffee, tea, yerba and cocoa; water, soft drinks and juice. They are the target.

Meat, fruit and vegetables are left out: shops sell them by weight under codes of their own, so the same product cannot be recognised in two shops. The comparison with all food is also printed, to show what that leaves out.

INDEC does not publish the weights in the same file. They are recovered by least squares, because each higher index is a fixed-weight average of the lower ones. The size of the error of that fit is reported.

## Our side

- **Product.** A barcode from the manufacturer. Codes that start with 2 belong to the shop and are left out.
- **Price.** For each barcode, banner, region and day: the median over the branches. The month is the geometric mean of its days.
- **Regular and promotional.** The headline uses the regular price, because several chains never report promotions and a mixed series would measure who reports. The second series uses the first promotional price when anybody can get it buying one unit.
- **Class.** By rules on the description, which can be read in one file. Their accuracy is measured on 300 products drawn at random and read one by one.
- **Doubtful prices.** At or below 10 pesos, or more than five times away from the median of the same barcode in other chains that day. Left out of the headline, and the result with them is also printed.
- **Stale retailers.** A retailer that has not changed 1% of its prices in four weeks is left out until it does.
- **Formula.** Time-product dummy: a regression of the logarithm of the price on product-and-banner and on month, by class and region. It uses only the thirteen months that end in the month being measured, and only its last movement is kept, so no month sees the future.
- **Weights.** Every retailer with at least five branches in the region counts the same, and inside each one every product counts the same. Sales are not public. A second result weighs retailers by branches.
- **Aggregation.** Classes and regions with the weights of INDEC.

## The measures

- **Headline:** mean absolute error of the monthly change, in percentage points, against the official change of the same six classes. With an interval from resampling months in pairs.
- Also: bias, correlation, largest miss, and the cumulative change over the whole period.
- **Simple rivals.** Repeating the last official change known, and the mean of the last three.
- **Uncertainty of each month.** Bootstrap by retailer and product.

If the headline is not better than repeating last month, the report will say so in its first line.

## Known before starting

- The archive has no days between 18 March and 30 June 2026. July is compared with March, against the official change of the same four months.
- One day a week was recovered. January 2025 has two days and February three.
- The official series was downloaded and its last months were seen while checking that the file had them. No index of ours existed then.

## Added before computing

- August 2024 only has its last two weeks, so September 2024 is not compared. The first change measured is October 2024.
- December 2026 is not over and has no official figure yet. Its estimate is published as a forecast, to be checked when INDEC publishes.
- The rows of the panel are products in a banner and region, and "at least five branches" is counted for the retailer in that region and month.
- The class of a product comes from the rule that matches earliest in its description, because the first word says what a thing is: "ravioles de ricota" are pasta. Retailers whose words no rule knows do not vote. The first version was read on a sample, its repeated mistakes were corrected, and the final accuracy comes from **a new sample drawn after the last change: 282 of 300 right (94%)**, and 129 of the 134 sold by more than one retailer. The 300 verdicts are in `warehouse/checks/class_sample.csv`.

---

# Second round, written after the first result

## What the first round said

It ran once, on commit `021e483`, over 23 changes between October 2024 and November 2026.

- **The index loses to the simplest rival.** It misses the official monthly change by 0.45 points on average (0.27 to 0.67). Repeating last month's official figure misses by 0.26.
- **The correlation of 0.94 comes from one point**, the four-month change of July 2026. Without it, it is 0.10. The report must never quote the first number alone.
- Chaining loses increases: the index adds up to 53% and INDEC to 64%. The same products compared directly between September 2024 and November 2026 rose about 60% to 63% in the large chains.
- Oils are the worst class: 44% against 89%. Every barcode counted the same, and there are four times more barcodes of olive oil (up 30%) than of sunflower oil (up 134%).

## What changes, and what that costs

A **second version** of the index is defined here, before computing it:

- **Weights.** Every price tag counts once: a product weighs as many branches as carry it. What more shops keep on the shelf is bought more, and it is the closest thing to sales that is public.
- **Chaining.** Mean splice: the new month is linked through every month that two consecutive windows share, instead of only the last one.

These two choices were made after seeing the errors of these same months. So **its error over them is not a clean test and will be labelled as such**. The clean test is every month from December 2026 on. The estimate of each month is committed before INDEC publishes it.

## A harder question: one product at a time

This is what the application shows: the price of the oil and of the yerba, not an average of all food. INDEC also publishes the average price of selected goods, with their size. That file had not been used. While checking its format I saw the prices of September to November 2026 of the GBA sheet, and no price of ours next to them.

- **Goods.** Every good in the GBA sheet that is sold packaged, and the ones in the regional sheet for the six regions. Each one is a rule on the description and a range of sizes, in `warehouse/seeds/goods.csv`. The rules are read against the products they pick, never against the official price.
- **Our price.** The median over every price tag of the region in the month, brought to the size of INDEC.
- **Our change.** The same time-product dummy, on the products of that good, with every price tag counting once.
- **Measure of the level.** The median gap between our price and the official one, in percent.
- **Measure of the change, and headline of this round.** The mean miss of the three-month change of each good in GBA, in percentage points. Two rivals that need no shelf data: every good rises like all packaged food did, and every good repeats its previous three-month change.
- Also: the same for one month and for twelve, the correlation after taking away what all goods share in each month, and the same for the six regions.
- Intervals from resampling goods, because the months of one good are not independent.

---

# A mistake in the data, found after the results

Drawing the map showed branches of Córdoba among those of Greater Buenos Aires. One chain writes the province of about thirty branches as the City of Buenos Aires. A branch now belongs to that region only if it is also within 40 km of the Obelisk, and one that is far away with that province is left without a region.

Everything was computed again with the same rules. No rule of the comparison was touched. What moved:

| | Before | After |
|---|---:|---:|
| Prices used | 1,312,173,947 | 1,306,920,333 |
| Three-month change of each good, mean miss | 2.56 | 2.56 |
| Twelve-month change of each good, mean miss | 4.82 | 4.85 |
| One-month change of each good, mean miss | 1.67 | 1.67 |
| Monthly change of all packaged food, second version | 0.38 | 0.37 |

No conclusion changed. The estimate of December 2026 was committed before the fix and stays as it was written.
