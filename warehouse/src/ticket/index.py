"""The formula of the index: a time-product dummy, with weights and with its uncertainty.

ln(price) = level of the product in that banner + level of the month. The second one is the index.
Everything here is arrays: no files, no dates, no shops.
"""

from dataclasses import dataclass

import numpy as np

WINDOW = 13  # months
FEW = 20  # products. With fewer than this in the last two months, there is no number


@dataclass(frozen=True)
class Panel:
    """One class in one region. Rows are products in a banner, columns are months."""

    price: np.ndarray  # logarithm of the price, NaN where it was not on the shelf
    retailer: np.ndarray  # an integer per row
    product: np.ndarray  # an integer per row
    branches: np.ndarray  # how many branches carried it each month, same shape as `price`


def equal_weights(panel: Panel) -> np.ndarray:
    """Every retailer counts the same each month, and so does every product inside a retailer."""
    return _share(panel, np.ones(panel.price.shape))


def branch_weights(panel: Panel) -> np.ndarray:
    return _share(panel, panel.branches.astype(float))


def _share(panel: Panel, size: np.ndarray) -> np.ndarray:
    here = ~np.isnan(panel.price)
    out = np.zeros(panel.price.shape)
    for r in np.unique(panel.retailer):
        rows = panel.retailer == r
        count = here[rows].sum(0)
        largest = np.where(here[rows], size[rows], 0).max(0)
        out[rows] = here[rows] * np.divide(largest, count, out=np.zeros(len(count)), where=count > 0)
    return out


def levels(price: np.ndarray, weight: np.ndarray) -> np.ndarray:
    """Level of each month, by weighted least squares. The first month with prices is zero."""
    y = np.where(weight > 0, np.nan_to_num(price), 0.0)
    total = weight.sum(1)
    used = (weight > 0).sum(1) >= 2  # a product seen once says nothing about change
    w, y, total = weight[used], y[used], total[used]
    if not len(w):
        return np.full(price.shape[1], np.nan)
    a = np.diag(w.sum(0)) - (w / total[:, None]).T @ w
    b = (w * (y - (w * y).sum(1, keepdims=True) / total[:, None])).sum(0)
    seen = np.flatnonzero(w.sum(0) > 0)
    out = np.full(price.shape[1], np.nan)
    out[seen[0]] = 0.0
    rest = seen[1:]
    if len(rest):
        out[rest] = np.linalg.lstsq(a[np.ix_(rest, rest)], b[rest], rcond=None)[0]
    return out


def movement(panel: Panel, weight: np.ndarray, month: int) -> float:
    """Change of the logarithm from the month before, with the last WINDOW months only."""
    start = max(0, month + 1 - WINDOW)
    both = (~np.isnan(panel.price[:, month - 1 : month + 1])).all(1)
    if both.sum() < FEW:
        return np.nan
    found = levels(panel.price[:, start : month + 1], weight[:, start : month + 1])
    return float(found[-1] - found[-2])


def chained(panel: Panel, weight: np.ndarray, few: int = FEW) -> np.ndarray:
    """Logarithm of the index of every month, each one written once and never corrected.

    A new month joins through every month its window shares with what was already published,
    not only through the last one. That is what stops the chain from drifting.
    """
    months = panel.price.shape[1]
    out = np.full(months, np.nan)
    for m in range(months):
        start = max(0, m + 1 - WINDOW)
        here = ~np.isnan(panel.price[:, m])
        if here.sum() < few:
            continue
        before = np.flatnonzero(~np.isnan(out[start:m]))
        if not len(before):
            out[m] = 0.0
            continue
        found = levels(panel.price[:, start : m + 1], weight[:, start : m + 1])
        joined = out[start:m][before] + found[-1] - found[before]
        joined = joined[~np.isnan(joined)]
        if len(joined):
            out[m] = joined.mean()
    return out


def tag_weights(panel: Panel) -> np.ndarray:
    """Every price tag counts once: a product weighs as many branches as carried it that month."""
    return np.where(np.isnan(panel.price), 0.0, panel.branches.astype(float))


def matched(panel: Panel, weight: np.ndarray, month: int) -> float:
    """The plain rival: average change of the products on the shelf in both months (Jevons)."""
    before, now = panel.price[:, month - 1], panel.price[:, month]
    both = ~np.isnan(before) & ~np.isnan(now)
    if both.sum() < FEW:
        return np.nan
    return float(np.average((now - before)[both], weights=weight[both, month]))


def resample(panel: Panel, weight: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """The same weights after drawing retailers and products again, with replacement."""
    out = weight
    for group in (panel.retailer, panel.product):
        names, place = np.unique(group, return_inverse=True)
        drawn = np.bincount(rng.integers(len(names), size=len(names)), minlength=len(names))
        out = out * drawn[place][:, None]
    return out
