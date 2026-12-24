"""From shelves to the monthly change of packaged food, and how far it is from INDEC."""

from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass, replace

import duckdb
import numpy as np
import polars as pl

from ticket import index
from ticket.index import (
    Panel,
    branch_weights,
    chained,
    equal_weights,
    matched,
    movement,
    resample,
    tag_weights,
)
from ticket.official import FOOD, PACKAGED, REGIONS, Official

ENOUGH_BRANCHES = 5
DRAWS = 200
SERIES = ("regular", "with_promo", "early", "by_branches", "matched", "with_doubtful")
SECOND = ("second", "second_early", "second_with_promo")


@dataclass(frozen=True)
class Shelf:
    """One class in one region, with every variant of the price."""

    region: str
    food: str
    panel: Panel
    with_promo: np.ndarray
    early: np.ndarray  # only the first 15 days of each month, like the next two
    early_branches: np.ndarray
    early_doubtful: np.ndarray
    doubtful: np.ndarray


def read(con: duckdb.DuckDBPyConnection) -> tuple[list[str], list[Shelf]]:
    rows = con.sql(
        """
        select *, sum(shops) over (partition by month, region, retailer) as retailer_branches from (
            select m.*, max(m.branches) over (partition by month, region, banner)
                / count(*) over (partition by month, region, banner)::double as shops
            from int_monthly as m
        )
        """
    ).pl()
    rows = rows.filter(pl.col("retailer_branches") >= ENOUGH_BRANCHES)
    months = sorted(rows["month"].unique())
    place = {m: i for i, m in enumerate(months)}
    rows = rows.with_columns(at=pl.col("month").replace_strict(place, return_dtype=pl.Int64))
    shelves = []
    for (region, food), part in rows.partition_by("region", "class", as_dict=True).items():
        part = part.with_columns(row=pl.struct("banner", "code").rank("dense").cast(pl.Int64) - 1)
        shape = (part["row"].max() + 1, len(months))

        def grid(name: str, part=part, shape=shape) -> np.ndarray:
            out = np.full(shape, np.nan)
            out[part["row"], part["at"]] = part[name].cast(pl.Float64).to_numpy()
            return out

        def label(name: str, part=part, shape=shape) -> np.ndarray:
            out = np.zeros(shape[0], dtype=np.int64)
            out[part["row"]] = part[name].rank("dense").to_numpy()
            return out

        branches = np.nan_to_num(grid("branches"))
        doubtful = np.nan_to_num(grid("doubtful")) > 0
        panel = Panel(grid("regular"), label("retailer"), label("code"), branches)
        shelves.append(
            Shelf(
                region,
                food,
                panel,
                grid("with_promo"),
                grid("early"),
                np.nan_to_num(grid("early_branches")),
                np.nan_to_num(grid("early_doubtful")) > 0,
                doubtful,
            )
        )
    return months, shelves


def _changes(shelf: Shelf) -> dict[str, np.ndarray]:
    """Change of the logarithm in each month, for every series, and the redraws of the headline."""
    months = shelf.panel.price.shape[1]
    trusted = replace(shelf.panel, price=np.where(shelf.doubtful, np.nan, shelf.panel.price))
    promo = replace(trusted, price=np.where(shelf.doubtful, np.nan, shelf.with_promo))
    out = {name: np.full(months, np.nan) for name in SERIES}
    out["draws"] = np.full((DRAWS, months), np.nan)
    equal, large = equal_weights(trusted), branch_weights(trusted)
    everything = equal_weights(shelf.panel)
    # The same draw of shops and products serves every month.
    seed = REGIONS.index(shelf.region) * 100 + PACKAGED.index(shelf.food)
    rng = np.random.default_rng(seed)
    drawn = [resample(trusted, equal, rng) for _ in range(DRAWS)]
    for m in range(1, months):
        out["regular"][m] = movement(trusted, equal, m)
        out["with_promo"][m] = movement(promo, equal_weights(promo), m)
        out["by_branches"][m] = movement(trusted, large, m)
        out["matched"][m] = matched(trusted, equal, m)
        out["with_doubtful"][m] = movement(shelf.panel, everything, m)
        half = trusted.price.copy()
        half[:, m] = np.where(shelf.early_doubtful[:, m], np.nan, shelf.early[:, m])
        first = replace(trusted, price=half)
        out["early"][m] = movement(first, equal_weights(first), m)
        for d, weight in enumerate(drawn):
            out["draws"][d, m] = movement(trusted, weight, m)
    return out


def _second(shelf: Shelf) -> dict[str, np.ndarray]:
    """The second version: every price tag counts once and the chain does not drift."""
    months = shelf.panel.price.shape[1]
    trusted = replace(shelf.panel, price=np.where(shelf.doubtful, np.nan, shelf.panel.price))
    promo = replace(trusted, price=np.where(shelf.doubtful, np.nan, shelf.with_promo))
    level = chained(trusted, tag_weights(trusted))
    out = {"second": _steps(level), "second_with_promo": _steps(chained(promo, tag_weights(promo)))}
    out["second_draws"] = np.full((DRAWS, months), np.nan)
    rng = np.random.default_rng(REGIONS.index(shelf.region) * 100 + PACKAGED.index(shelf.food))
    weight = tag_weights(trusted)
    for d in range(DRAWS):
        out["second_draws"][d] = _steps(chained(trusted, resample(trusted, weight, rng)))
    # What was known on the 15th: the first half of the month over the months already published.
    out["second_early"] = np.full(months, np.nan)
    for m in range(1, months):
        half, branches = trusted.price[:, : m + 1].copy(), trusted.branches[:, : m + 1].copy()
        half[:, m] = np.where(shelf.early_doubtful[:, m], np.nan, shelf.early[:, m])
        branches[:, m] = shelf.early_branches[:, m]
        first = replace(trusted, price=half, branches=branches)
        out["second_early"][m] = chained(first, tag_weights(first))[m] - level[m - 1]
    return out


def _steps(level: np.ndarray) -> np.ndarray:
    return np.concatenate([[np.nan], np.diff(level)])


def second(shelves: list[Shelf]) -> dict[tuple[str, str], dict[str, np.ndarray]]:
    with ProcessPoolExecutor(6) as pool:
        found = pool.map(_second, shelves)
        return {(s.region, s.food): c for s, c in zip(shelves, found, strict=True)}


def changes(shelves: list[Shelf]) -> dict[tuple[str, str], dict[str, np.ndarray]]:
    with ProcessPoolExecutor(6) as pool:
        found = pool.map(_changes, shelves)
        return {(s.region, s.food): c for s, c in zip(shelves, found, strict=True)}


def combine(
    found: dict[tuple[str, str], dict[str, np.ndarray]],
    official: Official,
    months: list[str],
    series: str,
) -> np.ndarray:
    """Percent change of the six classes in the whole country, with the weights of INDEC.

    A class without a number in a region takes no part, and the others fill its place.
    """
    shape = next(iter(found.values()))[series].shape
    out = np.full(shape, np.nan)
    for m in range(1, len(months)):
        weight, change = [], []
        for (region, food), c in found.items():
            weight.append(share(official, region, food, months[m - 1]))
            change.append(np.expm1(c[series][..., m]))
        weight = np.array(weight)[:, None]
        change = np.array(change).reshape(len(weight), -1)
        here = ~np.isnan(change)
        total = (weight * here).sum(0)
        value = np.divide(
            (weight * np.nan_to_num(change)).sum(0),
            total,
            out=np.full(change.shape[1], np.nan),
            where=total > 0,
        )
        out[..., m] = value.reshape(shape[:-1]) * 100
    return out


def share(official: Official, region: str, food: str, month: str) -> float:
    """What this class in this region weighs in the national index at the prices of `month`."""
    at = official.months.index(month)
    return (
        official.region_weights[region]
        * official.class_weights[region][food]
        * official.index[food, region][at]
    )


def official_change(official: Official, before: str, now: str, classes=PACKAGED) -> float:
    """The same average, over what INDEC published."""
    a, b = official.months.index(before), official.months.index(now)
    if classes == (FOOD,):
        return float(official.national[b] / official.national[a] - 1) * 100
    pairs = [(r, c) for r in REGIONS for c in classes]
    weight = np.array([share(official, r, c, before) for r, c in pairs])
    rel = np.array([official.index[c, r][b] / official.index[c, r][a] - 1 for r, c in pairs])
    return float(np.average(rel, weights=weight)) * 100


def judge(estimate: np.ndarray, truth: np.ndarray) -> dict[str, float]:
    """Errors in percentage points, with an interval from redrawing pairs of months."""
    miss = estimate - truth
    rng = np.random.default_rng(0)
    pairs = np.arange(len(miss) - 1)
    draws = []
    for _ in range(2000):
        start = rng.choice(pairs, size=-(-len(miss) // 2))
        draws.append(np.abs(np.concatenate([miss[start], miss[start + 1]])[: len(miss)]).mean())
    return {
        "mean_miss": float(np.abs(miss).mean()),
        "mean_miss_95": [float(q) for q in np.quantile(draws, (0.025, 0.975))],
        "bias": float(miss.mean()),
        "largest": float(np.abs(miss).max()),
        "correlation": float(np.corrcoef(estimate, truth)[0, 1]),
    }


__all__ = ["changes", "combine", "index", "judge", "official_change", "read"]
