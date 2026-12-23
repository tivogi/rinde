"""Runs every measurement of the protocol, in order, and leaves them in one file."""

import json
from itertools import pairwise
from pathlib import Path

import duckdb
import numpy as np

from ticket import measure
from ticket.official import FOOD, FRESH, PACKAGED, Official, load

FIRST = "2024-10"  # August 2024 only has its last two weeks, so September cannot be compared


def run(database: Path, indec: Path, out: Path) -> dict:
    official = load(indec)
    with duckdb.connect(str(database), read_only=True) as con:
        months, shelves = measure.read(con)
        facts = describe(con)
    found = measure.changes(shelves)
    known = [m for m in months if FIRST <= m <= official.months[-1]]
    at = np.array([months.index(m) for m in known])
    truth = np.array([measure.official_change(official, months[i - 1], months[i]) for i in at])
    rivals = {
        name: np.array([rival(official, months[i - 1], months[i], count) for i in at])
        for name, count in (("repeat_last_month", 1), ("mean_of_three", 3))
    }
    all_food = [measure.official_change(official, months[i - 1], months[i], (FOOD,)) for i in at]

    result = {
        "days": facts["days"],
        "prices": facts["prices"],
        "official_until": official.months[-1],
        "official_misfit_percent": round(official.misfit, 3),
        "packaged_share_of_food": packaged_share(official),
        "months": [
            {"month": m, "since": months[i - 1], "official": t, "all_food": f}
            for m, i, t, f in zip(known, at, truth, all_food, strict=True)
        ],
        "series": {},
        "rivals": {},
        "classes": {},
        "without_number": sorted(
            f"{food} {region}" for (region, food), c in found.items() if np.isnan(c["regular"][at]).any()
        ),
    }
    for name in measure.SERIES:
        estimate = measure.combine(found, official, months, name)
        for row, value in zip(result["months"], estimate[at], strict=True):
            row[name] = float(value)
        result["series"][name] = measure.judge(estimate[at], truth)
        result["series"][name]["accumulated"] = _accumulated(estimate[at])
    result["official_accumulated"] = _accumulated(truth)
    draws = measure.combine(found, official, months, "draws")
    for row, i in zip(result["months"], at, strict=True):
        row["regular_95"] = [float(q) for q in np.nanquantile(draws[:, i], (0.025, 0.975))]
    for name, estimate in rivals.items():
        result["rivals"][name] = measure.judge(estimate, truth)
    regular = np.array([row["regular"] for row in result["months"]])
    result["against_all_food"] = measure.judge(regular, np.array(all_food))
    for food in PACKAGED:
        one = {k: c for k, c in found.items() if k[1] == food}
        estimate = measure.combine(one, official, months, "regular")[at]
        real = np.array([measure.official_change(official, months[i - 1], months[i], (food,)) for i in at])
        result["classes"][food] = {**measure.judge(estimate, real), "accumulated": _accumulated(estimate)}
        result["classes"][food]["official_accumulated"] = _accumulated(real)
    ahead = [i for i, m in enumerate(months) if m > official.months[-1]]
    result["forecast"] = [forecast(found, official, months, i, draws) for i in ahead]
    out.write_text(json.dumps(_round(result), indent=1, ensure_ascii=False) + "\n", "utf-8", newline="\n")
    return result


def forecast(found, official: Official, months: list[str], i: int, draws: np.ndarray) -> dict:
    """A month without an official figure, weighed at the last known prices."""
    out = {"month": months[i], "since": months[i - 1]}
    for name in ("regular", "with_promo"):
        out[name] = float(measure.combine(found, official, months, name)[i])
    out["regular_95"] = [float(q) for q in np.nanquantile(draws[:, i], (0.025, 0.975))]
    return out


def describe(con: duckdb.DuckDBPyConnection) -> dict:
    days, prices = con.sql("select count(distinct day), sum(prices) from mart_coverage").fetchall()[0]
    return {"days": days, "prices": int(prices)}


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


def _round(value):
    if isinstance(value, dict):
        return {k: _round(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_round(v) for v in value]
    return round(value, 4) if isinstance(value, float) else value
