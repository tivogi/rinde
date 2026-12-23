# 03. The measure

**Read first:** `docs/ARCHITECTURE.md` ("Models"), ADR 0003 and 0004, `docs/DATA-NOTES.md`.

**Build:**

1. Pairs: same bar code and branch on two dates.
2. Change by product, chain and province with a geometric mean, always next to the number of pairs.
3. Coverage: which retailers reported each day, and the rule that marks a day as incomplete.
4. Baskets: a ready one of fourteen common products and the data needed to build your own. A chain sells the product or it does not: never replace one brand with another.
5. `contracts/basket.schema.json` and `contracts/map.schema.json`, and an export that validates before writing.

**Tests with small hand-made tables:** a product that disappears, a new cheaper brand that must not lower the result, a rise and the equal fall that cancel out, a chain that skips a day, and a price with the decimal point moved.

**Do not:** publish a number with few pairs, call it "inflation" without saying whose basket, or fill gaps.

**Done when:** tests pass, you followed one product by hand from the raw file to the JSON, and you explain the three largest changes of the week: real, offer or error?
