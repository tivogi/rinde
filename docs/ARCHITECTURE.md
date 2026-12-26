# Architecture

## Goal

Turn about fourteen million prices a day into one picture that needs no explanation: the same groceries in every supermarket, each receipt as long as its price, and how much of it was added since 2024.

Out of scope: an official index, price predictions for shoppers, a shopping app, live prices.

## Shape

```mermaid
flowchart LR
  sepa[Official daily files<br/>overwritten every week] --> collector[Collector<br/>19:00, every day]
  old[Public copies<br/>since August 2024] --> collector
  collector --> raw[(Parquet by date<br/>never edited)]
  raw --> staging[Staging<br/>types and repairs]
  staging --> shelf[Shelf<br/>middle branch, by day]
  forecast[forecasts<br/>one file a month, never edited]
  shelf --> goods[Goods of INDEC]
  shelf --> marts[Baskets, branches, coverage]
  indec[INDEC<br/>official prices] --> judge[Evaluation]
  goods --> judge
  judge --> report[docs/EVALUATION.md]
  judge --> forecast
  marts --> export{{Export<br/>contracts and a guard}}
  judge --> export
  forecast --> export
  export --> files[(Small files)]
  files --> page[Static page]
```

## Why the collector came first

The Ministry publishes one file per weekday and overwrites it the next week. Whoever does not save them has seven days of history. [catdevnull](https://github.com/catdevnull/sepa-precios-metadata/blob/main/index.md) saved many of them since 2024 and keeps them public: one day a week was recovered from there. Since December 2026 this project saves every day by itself.

| Property | How |
|---|---|
| Safe to repeat | Compares the publication date of each file with what is stored, and downloads only what is missing |
| Never leaves half a day | Converts in a temporary folder, checks the row count, then renames it |
| Survives cuts | Resumes the download, retries three times, checks the size |
| Never two at once | Operating system lock, released even if the process dies |
| Does not fill the disk | Stops below 50 GB free |
| Loses nothing in silence | Lines that do not fit go to `rejected.txt`, and the manifest counts them |

It keeps every value as text. Interpreting comes later, and can be repeated.

## Data, as it really comes

- Today, some 14 million prices a day from 15 to 17 retailers: about 110 MB as Parquet, against more than 300 MB as published. The whole archive goes from 6.2 to 15.3 million prices and from 14 to 30 retailers a day.
- One retailer writes line breaks inside its branch records, up to three in one record. The collector sets the pieces aside and staging puts them together again. All 2,651 records came back whole.
- One retailer breaks some 123,000 lines of prices, 0.01% of all. Those are counted in the manifests and left out.
- One chain leaves the province of some branches blank, and another writes the code of the capital, `AR-C`, in some thirty branches a thousand kilometres away. The map showed them. They take the province of the nearest branch that has a sound one, if it is within 30 km.
- The reference unit price is reported in five different ways. It is ignored and computed again from the net content.
- Some retailers skip days, and one appeared in September 2025.

## Models

| Layer | Contains | Example of a test |
|---|---|---|
| Staging | One model per source file, with types, repaired branches and regions, and which edition of each day is stored | A record that cannot be repaired is counted. Fewer than 1% of the prices may belong to no region |
| Intermediate | The shelf by day, banner and region; the class and size of each bar code; the 35 goods of INDEC | One row per product, shop, region and day |
| Marts | The receipt by month, the receipt by branch, coverage by day, and the same two for every product that can be compared | A shop that stopped changing prices is marked as stale. Every compared product has two companies, and few prices are in doubt |

The shelf is built one day at a time, so a new day costs ten seconds and a full rebuild takes about half an hour on a desktop computer. The source sometimes publishes a day again with corrections. `int_days` remembers which edition is behind each day of the shelf, so the next run finds the corrected ones and builds them again.

## The large catalogue

`int_compared` keeps the bar codes that two companies sell in the same region in the last month, and `mart_goods` and `mart_branch_goods` hold their prices ([ADR 0009](adr/0009-every-product-two-companies-sell.md)). Of some 60,000 codes a day in Greater Buenos Aires, 24,455 are in two shops or more and 15,252 in two companies. Over the six regions, 18,370 different products pass. Without those whose prices are too far apart or whose type no rule knows, and with the 118 of the first load, the page compares 18,237.

`src/ticket/names.py` writes the names. Every rule is a line in a table of `warehouse/rules/`:

| Table | Says | Lines |
|---|---|---:|
| `words.csv` | What a shortened word means | 371 |
| `context.csv` | What it means next to another one | 21 |
| `spelling.csv` | Accents, and words that are already whole | 483 |
| `brands.csv` | Brands as their owners write them | 60 |
| `types.csv` | Which of 116 types a product is | 116 |

A cut word that no table has is completed with a longer one that another chain wrote for the same code. The brand, the size and the type go by vote. When as many chains say 110 g as 220 g, the page gives no size and no price per kilo.

**Greater Buenos Aires** is, for INDEC, the capital and 24 districts around it. Here it is every branch of those two provinces within 40 km of the Obelisk, because the source does not say the district. It is close and not the same.

## The forecast

From day 20 of each month, `ticket forecast` writes the expected average price of each good to `forecasts/`, in a file that no command can replace. The page reads that file and not a newer calculation, so what is compared with INDEC later is what was said before.

## The page

`web/src/basket.ts` holds every sum and every comparison. It touches neither the screen nor the network, and has its own tests. The page knows the data only through `contracts/`.

- **Comparing shops.** The largest complete table of shops by products, trying every group of shops ([ADR 0003](adr/0003-matched-basket.md)).
- **One scale.** A pixel is the same money in every receipt and in every month. The scale fits the longest receipt of the whole period in the window.
- **In pieces.** The page opens with the index, a region and 118 products. `goods.json`, with every name, waits for the search, and `src/search.ts` prepares its words once. Each file of prices has 48 products, in the shape that [packed.md](../contracts/packed.md) describes. All of them carry one number, so a page that stayed open does not mix two days.
- **The map.** One canvas and no tiles. The browser adds the basket in 2,500 branches in ten milliseconds.
- **The address.** It holds the basket, the region, the dates and the shop, so a link opens the same page.

## What can go wrong

[RUNBOOK.md](RUNBOOK.md) has what to do. In short: a broken model never stops the collector, and a strange export never replaces the files that are live.

## Security and privacy

No accounts, no cookies, no analytics and no server. The basket stays in the browser and in the link a person chooses to share. The content policy allows the page to talk only to its own files. No keys are needed anywhere.

## Tests

- **Collector:** exact values, repeated runs, corrected days, broken lines, unreadable retailers, unexpected files, network errors and a full disk.
- **Models:** every model is built by the tests over a small made-up market, with a broken branch record, a wrong province and a corrected day inside. On the real data, data tests in every layer, and a sample of 300 classes read by hand.
- **Index:** made-up markets whose right answer is known, and one that proves that no month sees a later one.
- **Names:** what the chains really write, and what must come out.
- **Export:** a strange day, a shop that vanishes or a fifth of the products gone must leave the live files byte by byte as they were.
- **Prices:** `python checks/published.py` takes 4,000 cells of the receipts and 3,000 of the map at random, and works them out again with another program, straight from the files of the chains. In two draws, 3,485 of those cells had a price, and every one was the same as in the source.
- **Page:** the sums, the search, the packed files, the bar codes against the standard and the address in both directions. In a real browser: every total against the published files, also with 18 carts drawn from the whole catalogue, what each supermarket is missing, old links, white plus red, every mark of the timeline, a region that does not load, nine screens in both languages, and letters twice as big.

## Known limits

- Only large retailers report. Corner shops, butchers and markets are not there.
- Discounts from banks and loyalty cards are not in the data.
- Between August 2024 and December 2026 there is one day per week at best. From 18 March to 30 June 2026 there is none in the public copies we know.
- Each month on the page is one day, the one written under it, and not an average.
- A product needs two companies in the same region. What a single chain sells, its own brands included, is not there.
- Meat, bread, cheese, fruit and vegetables by weight have codes printed in the shop. They cannot be compared.
- The names come from rules. In a sample of 200, drawn after the last change to the rules and read one by one by Claude, 7 names do not say which product it is and 11 types are wrong (`warehouse/checks/names_sample.csv`). They are in Spanish, as on the pack, with the type in English.
- The first load has 118 products chosen by hand among those that most chains report.
- The collector depends on one home computer being turned on at least once a week, and the page on somebody opening the daily run.
