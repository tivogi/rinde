"""Runs every measurement of the protocol, in order, and leaves them in one file."""

from itertools import pairwise
from pathlib import Path

import duckdb
import numpy as np

from ticket import goods, measure
from ticket.official import FRESH, PACKAGED, Official, load
from ticket.official import goods as published_goods

SINCE = "2024-09"  # the first whole month
FIRST = "2024-10"  # August 2024 only has its last two weeks, so September cannot be compared


GAP = "2026-07"  # four months at once, because the archive has a hole before it
SPANS = (1, 3, 12)
RIVALS = ("ours", "everything_rises_alike", "it_repeats")


def run(database: Path, indec: Path) -> dict:
    official = load(indec)
    with duckdb.connect(str(database), read_only=True) as con:
        months, shelves = measure.read(con)
        facts = describe(con)
        _, found = goods.read(con, published_goods(indec))
        foods = {g for (g,) in con.sql("select good from goods where kind = 'food'").fetchall()}
    return _plain(
        {
            **facts,
            "official_until": official.months[-1],
            "official_misfit_percent": official.misfit,
            "packaged_share_of_food": packaged_share(official),
            "goods": one_by_one(found, months, official, foods),
            "index": whole(months, shelves, official),
        }
    )


def one_by_one(found: list[goods.Good], months: list[str], official: Official, foods: set[str]) -> dict:
    """The second round: each good against its official price."""
    packaged = np.full(len(months), np.nan)
    packaged[0] = 0.0
    for i in range(1, len(months)):
        if months[i] in official.months:
            step = measure.official_change(official, months[i - 1], months[i])
            packaged[i] = packaged[i - 1] + np.log1p(step / 100)
    gba = [g for g in found if g.region == "GBA"]
    rest = [g for g in found if g.region != "GBA"]
    first, last = months.index(SINCE), months.index(official.months[-1])
    whole_period = [
        {
            "good": g.good,
            "ours": goods.percent(g.index[last] - g.index[first]),
            "official": float(g.official[last] / g.official[first] - 1) * 100,
        }
        for g in gba
    ]
    pair = np.array([[w["ours"], w["official"]] for w in whole_period])
    return {
        "price": goods.level_gap(gba),
        "change": {
            place: {
                str(span): goods.judge(goods.compare(chosen, months, span, packaged), RIVALS, span)
                for span in SPANS
            }
            for place, chosen in (
                ("GBA", gba),
                ("foods", [g for g in gba if g.good in foods]),
                ("other_goods", [g for g in gba if g.good not in foods]),
                ("other_regions", rest),
            )
        },
        "whole_period": {
            "since": SINCE,
            "until": official.months[-1],
            "mean_miss": float(np.abs(pair[:, 0] - pair[:, 1]).mean()),
            "correlation": float(np.corrcoef(pair.T)[0, 1]),
            "goods": whole_period,
        },
        "forecast": [
            {
                "month": months[-1],
                "since": months[last],
                "good": g.good,
                "change": goods.percent(g.index[-1] - g.index[last]),
                "last_official": g.official[last],
            }
            for g in gba
        ]
        if months[-1] > official.months[-1]
        else [],
    }


def whole(months: list[str], shelves: list[measure.Shelf], official: Official) -> dict:
    """The index of all packaged food: the first version, its rivals and the second version."""
    found = measure.changes(shelves)
    for key, more in measure.second(shelves).items():
        found[key].update(more)
    at = np.array([i for i, m in enumerate(months) if FIRST <= m <= official.months[-1]])
    apart = np.array([months[i] != GAP for i in at])
    truth = np.array([measure.official_change(official, months[i - 1], months[i]) for i in at])
    rows = [
        {"month": months[i], "since": months[i - 1], "official": t} for i, t in zip(at, truth, strict=True)
    ]
    series = {}
    for name in (*measure.SERIES, *measure.SECOND):
        estimate = measure.combine(found, official, months, name)[at]
        for row, value in zip(rows, estimate, strict=True):
            row[name] = value
        series[name] = _judge(estimate, truth, apart)
    for name, draws in (("regular", "draws"), ("second", "second_draws")):
        many = measure.combine(found, official, months, draws)[:, at]
        ends = np.nanquantile(many, (0.025, 0.975), axis=0)
        for row, pair in zip(rows, ends.T, strict=True):
            row[f"{name}_95"] = pair
        series[name]["official_inside_95"] = int(((ends[0] <= truth) & (truth <= ends[1])).sum())
    rivals = {}
    for name, count in (("repeat_last_month", 1), ("mean_of_three", 3)):
        estimate = np.array([rival(official, months[i - 1], months[i], count) for i in at])
        rivals[name] = _judge(estimate, truth, apart)
    classes = {}
    for food in PACKAGED:
        one = {k: c for k, c in found.items() if k[1] == food}
        real = np.array([measure.official_change(official, months[i - 1], months[i], (food,)) for i in at])
        classes[food] = {"official_accumulated": _accumulated(real)} | {
            name: _judge(measure.combine(one, official, months, name)[at], real, apart)
            for name in ("regular", "second")
        }
    return {
        "months": rows,
        "official_accumulated": _accumulated(truth),
        "series": series,
        "rivals": rivals,
        "classes": classes,
        "forecast": [
            {
                "month": m,
                "since": months[i - 1],
                "change": measure.combine(found, official, months, "second")[i],
                "change_95": np.nanquantile(
                    measure.combine(found, official, months, "second_draws")[:, i], (0.025, 0.975)
                ),
            }
            for i, m in enumerate(months)
            if m > official.months[-1]
        ],
    }


def _judge(estimate: np.ndarray, truth: np.ndarray, apart: np.ndarray) -> dict:
    out = measure.judge(estimate, truth)
    out["accumulated"] = _accumulated(estimate)
    out["correlation_without_the_gap"] = float(np.corrcoef(estimate[apart], truth[apart])[0, 1])
    return out


def describe(con: duckdb.DuckDBPyConnection) -> dict:
    days, last, prices = con.sql(
        "select count(distinct day), max(day), sum(prices) from mart_coverage"
    ).fetchall()[0]
    return {"days": days, "last_day": str(last), "prices": int(prices)}


def packaged_share(official: Official) -> float:
    total = sum(
        official.region_weights[r] * w[c] for r, w in official.class_weights.items() for c in PACKAGED
    )
    everything = sum(
        official.region_weights[r] * w[c]
        for r, w in official.class_weights.items()
        for c in (*PACKAGED, *FRESH)
    )
    return total / everything


def rival(official: Official, since: str, month: str, count: int) -> float:
    """What repeating the mean of the last `count` published changes would say of this month.

    After a hole in our archive it knows every official month in between, as anybody would.
    """
    before = [m for m in official.months if m < month]
    recent = [measure.official_change(official, a, b) for a, b in pairwise(before[-count - 1 :])]
    until_then = measure.official_change(official, since, before[-1])
    return ((1 + until_then / 100) * (1 + float(np.mean(recent)) / 100) - 1) * 100


def _accumulated(changes: np.ndarray) -> float:
    return float((np.prod(1 + changes / 100) - 1) * 100)


def _plain(value):
    """Numbers short enough to be read in a diff."""
    if isinstance(value, dict):
        return {k: _plain(v) for k, v in value.items()}
    if isinstance(value, list | tuple | np.ndarray):
        return [_plain(v) for v in value]
    if isinstance(value, float | np.floating):
        return None if np.isnan(value) else round(float(value), 4)
    return value
