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
