# Architecture

## Goal

Turn about fourteen million prices a day into one answer that fits on a receipt: how much more the same basket costs, in your shop, since a given day.

Out of scope: an official index, price predictions, a shopping app, live prices.

## Shape

```mermaid
flowchart LR
  sepa[Official daily files<br/>overwritten every week] --> collector[Collector<br/>runs every day]
  collector --> raw[(Parquet by date<br/>never edited)]
  raw --> staging[Staging<br/>types and repairs]
  staging --> middle[Intermediate<br/>same product, same branch]
  middle --> marts[Marts<br/>baskets and provinces]
  marts --> contract{{contracts/*.schema.json}}
  contract --> json[(Small JSON files)]
  json --> site[Static site<br/>receipt and map]
```

The collector exists and runs. From staging onwards it is the plan of the stages in `prompts/`.

## Why the collector came first

The Ministry publishes one file per weekday and overwrites it the next week. Whoever does not save them has seven days of history. So the first thing built was a small, boring, reliable program that saves them.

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

Measured in the first seven days, 17 to 23 December 2026:

- Between 13.7 and 15.2 million prices per day, from 15 to 17 retailers. About 110 MB per day as Parquet, against more than 300 MB as published.
- One retailer writes line breaks inside its branch records: 111 broken lines on each of the first six days and none on the seventh. They are kept, and rebuilt in staging.
- Some retailers miss days. That is a gap, not a zero.
- The reference unit price is reported in five different ways (per 300 g, per 100 g undivided, per half unit and others). It is ignored and computed again from net content.

## Models

| Layer | Contains | Example of a test |
|---|---|---|
| Staging | One table per source file, with types, repaired branches and known units | Every price belongs to a known branch |
| Intermediate | Same product and same branch on two dates | A pair never mixes two branches |
| Marts | Change per basket, chain and province; coverage per day | A day below the coverage limit is marked as incomplete |

**The measure.** For each product, the ratio between its two prices in the same branch. Ratios are combined with a geometric mean, so that a rise and the equal fall cancel out. The receipt itself uses plain prices, because people check it by adding.

## What can go wrong

| Failure | Response |
|---|---|
| The computer was off | The next run recovers up to seven days |
| A retailer sends an unreadable file | The rest is saved and the manifest names it |
| The format changes | Conversion fails for that day, the downloaded file stays, and the log says why |
| A price has a wrong decimal point | It is flagged by a test against the median of the product. It is shown as doubtful, not corrected |
| A day is incomplete | It is marked in the data and on the screen |

## Security and privacy

No accounts. The basket a person builds stays in the browser and in the link they choose to share. No keys are needed.

## Tests

The collector has tests for exact values, repeated runs, corrected days, broken lines, unreadable retailers, unexpected files, network errors and a full disk. The models add data tests in every layer and a comparison of totals between the raw file and the site.

## Known limits

- Only large retailers report. Corner shops, butchers and markets are not there.
- Listed prices do not include every bank discount or loyalty offer.
- History starts on 17 December 2026.
- The collector depends on one home computer being turned on at least once a week.
