# 0003. Compare the same product in the same branch

**Status:** accepted, 2026-12-23

## Context

The average price of a category can rise because everything costs more, or because the cheap brand was missing that day. Shops also report different products each day.

## Decision

A change is computed only for pairs: same bar code, same branch, two dates. Pairs are combined with a geometric mean. Each result carries how many pairs support it, and below a minimum it is not published.

## Alternatives

- **Average price per category:** easy, and it moves when the assortment moves.
- **Weights from the national survey:** closer to an official index, and it would invite people to read it as one.

## Consequences

New products do not count until they have two dates. The number describes the chosen basket and not the cost of living.
