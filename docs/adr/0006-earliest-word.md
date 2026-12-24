# 0006. The first word that a rule knows decides the class of a product

**Status:** accepted, 2026-12-23

## Context

The source has no categories, only what each retailer wrote. The evaluation needs the six packaged classes of INDEC.

## Decision

Eleven rules on the description, in one CSV file. The rule that matches earliest wins, because the first word says what a thing is: "ravioles de ricota" are pasta, not cheese. Retailers vote on each bar code.

Accuracy was read by hand on 300 products drawn after the last change: 282 right (94%). The verdicts are in `warehouse/checks/class_sample.csv`.

## Alternatives

- **A language model:** probably better on odd names, but it costs money on every run and cannot be read in one file.
- **A list of bar codes by hand:** 40,000 of them.

## Consequences

Anyone can see why a product landed in a class. Odd descriptions still fail, mostly in products sold by one retailer.
