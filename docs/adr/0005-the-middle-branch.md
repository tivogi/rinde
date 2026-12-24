# 0005. A shop's price is the one at its middle branch

**Status:** accepted, 2026-12-23

## Context

A chain can have 700 branches in a region, with several price zones. The page needs one price per product.

## Decision

The median over the branches of the banner in the region. The receipt says how many branches there are and which day they reported. The map shows every branch by itself, because there the difference between them is the point.

## Alternatives

- **The cheapest branch:** a price that most customers of the chain never see.
- **The mean:** one branch with a misplaced decimal point moves it.

## Consequences

The total on the receipt may match no single branch. A price at or below 10 pesos, or more than five times away from what other chains ask, is left out as doubtful.
