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
  shelf --> goods[Goods of INDEC]
  shelf --> marts[Baskets, branches, coverage]
  indec[INDEC<br/>official prices] --> judge[Evaluation]
  goods --> judge
  judge --> report[docs/EVALUATION.md]
  marts --> export{{Export<br/>contracts and a guard}}
  judge --> export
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

- Between 13.7 and 15.2 million prices per day, from 15 to 17 retailers. About 110 MB per day as Parquet, against more than 300 MB as published.
- One retailer writes line breaks inside its branch records. They are kept, and rebuilt in staging.
- One chain writes the code of the capital, `AR-C`, in some thirty branches of other provinces. The map showed them. They belong to no region now.
- The reference unit price is reported in five different ways. It is ignored and computed again from the net content.
- Some retailers skip days, and one appeared in September 2025.

## Models

| Layer | Contains | Example of a test |
|---|---|---|
| Staging | One view per source file, with types, repaired branches and regions | Every price belongs to a known branch |
| Intermediate | The shelf by day, banner and region; the class and size of each bar code; the 35 goods of INDEC | One row per product, shop, region and day |
| Marts | The receipt by month, the receipt by branch, coverage by day | A shop that stopped changing prices is marked as stale |

The shelf is built one day at a time, so a new day costs seconds and a full rebuild takes about twenty minutes on a desktop computer.

## The page

`web/src/basket.ts` holds every sum and every comparison. It touches neither the screen nor the network, and has its own tests. The page knows the data only through `contracts/`.

- **Comparing shops.** The largest complete table of shops by products, trying every group of shops ([ADR 0003](adr/0003-matched-basket.md)).
- **One scale.** A pixel is the same money in every receipt and in every month. The scale fits the longest receipt of the whole period in the window.
- **The map.** One canvas and no tiles. The browser adds the basket in 2,338 branches in ten milliseconds.
- **The address.** It holds the basket, the region, the dates and the shop, so a link opens the same page.

## What can go wrong

[RUNBOOK.md](RUNBOOK.md) has what to do. In short: a broken model never stops the collector, and a strange export never replaces the files that are live.

## Security and privacy

No accounts, no cookies, no analytics and no server. The basket stays in the browser and in the link a person chooses to share. The content policy allows the page to talk only to its own files. No keys are needed anywhere.

## Tests

- **Collector:** exact values, repeated runs, corrected days, broken lines, unreadable retailers, unexpected files, network errors and a full disk.
- **Models:** data tests in every layer, and a sample of 300 classes read by hand.
- **Index:** made-up markets whose right answer is known.
- **Export:** a strange day must leave the live files byte by byte as they were.
- **Page:** the sums, the bar codes against the standard, the address in both directions, and the whole page in a browser at six sizes and in both languages.

## Known limits

- Only large retailers report. Corner shops, butchers and markets are not there.
- Discounts from banks and loyalty cards are not in the data.
- Between August 2024 and December 2026 there is one day per week at best, and none from April to June 2026.
- The catalogue is 118 products chosen by hand among those that most chains report.
- The collector depends on one home computer being turned on at least once a week.
