# 05. The receipt

**Read first:** `docs/DESIGN.md`, `design/tokens.css`, `design/key-screen.html` (approved: it is the reference), and `contracts/`.

**Build** in `web/`, with Vite, React and strict TypeScript:

1. Types generated from the schemas, and pure functions for the basket: add, remove, total, change, height of each line.
2. The approved screen with real data: shelf, receipt, trolley and choice of shop.
3. Search over the products, with the index loaded only when it is used.
4. The basket saved in the browser and in the link, without a server.
5. Every state in `DESIGN.md`. Pay attention to the product that is missing one day.

**Do not:** redesign, use a chart library, or show a percentage without its basket.

**Check with your own eyes:** 390, 768 and 1440 px, both languages, a shop with gaps, one product, thirty products. At least three rounds of corrections.

**Done when:** tests and build pass, the trolley works with the keyboard, the total on screen matches a sum by hand, axe reports no serious problems, and movement holds 60 frames per second.
