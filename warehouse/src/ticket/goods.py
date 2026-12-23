"""One good at a time: the price of the oil and the yerba against the ones INDEC publishes."""

from dataclasses import dataclass

import duckdb
import numpy as np
import polars as pl

from ticket import index
from ticket.index import Panel, chained, tag_weights

FEW = 10  # rows of a good in a region. With fewer, there is no number


@dataclass(frozen=True)
class Good:
    """One good in one region. Both series have a value per month, NaN where there is none."""

    good: str
    region: str
    ours: np.ndarray  # pesos, the median price tag
    index: np.ndarray  # logarithm, from the time-product dummy
    official: np.ndarray  # pesos


def read(
    con: duckdb.DuckDBPyConnection, published: dict[tuple[str, str], dict[str, float]]
) -> tuple[list[str], list[Good]]:
    """Every good in GBA with the detailed table, and the regional table everywhere else."""
    rows = con.sql("select * from int_goods_monthly").pl()
    names = con.sql("select good, indec, indec_regional from goods").pl()
    months = sorted(rows["month"].unique())
    place = {m: i for i, m in enumerate(months)}
    rows = rows.with_columns(at=pl.col("month").replace_strict(place, return_dtype=pl.Int64))
    parts = rows.partition_by("good", "region", as_dict=True)
    out = []
    for good, detailed, regional in names.iter_rows():
        for region in ("GBA", "Pampeana", "Noreste", "Noroeste", "Cuyo", "Patagonia"):
            key = ("GBA, detailed", detailed) if region == "GBA" else (region, regional)
            if (good, region) not in parts or not key[1]:
                continue
            official = np.array([published[key].get(m, np.nan) for m in months])
            level, logs = series(parts[good, region], len(months))
            out.append(Good(good, region, level, logs, official))
    return months, out


def series(part: pl.DataFrame, months: int) -> tuple[np.ndarray, np.ndarray]:
    part = part.with_columns(row=pl.struct("banner", "code").rank("dense").cast(pl.Int64) - 1)
    price = np.full((part["row"].max() + 1, months), np.nan)
    price[part["row"], part["at"]] = part["price"].to_numpy()
    branches = np.zeros(len(price))
    np.maximum.at(branches, part["row"].to_numpy(), part["branches"].to_numpy())
    none = np.zeros(len(price), dtype=np.int64)
    panel = Panel(price, none, none, branches)
    weight = tag_weights(panel)
    level = np.full(months, np.nan)
    for m in range(months):
        here = weight[:, m] > 0
        if here.sum() >= FEW:
            level[m] = np.exp(weighted_median(price[here, m], weight[here, m]))
    return level, chained(panel, weight, FEW)


def weighted_median(value: np.ndarray, weight: np.ndarray) -> float:
    order = np.argsort(value)
    total = np.cumsum(weight[order])
    return float(value[order][np.searchsorted(total, total[-1] / 2)])


def compare(goods: list[Good], months: list[str], span: int, packaged: np.ndarray) -> pl.DataFrame:
    """One row per good and month: the change over `span` months, ours, the official and the rivals.

    `packaged` is the logarithm of the official index of all packaged food in each month.
    """
    number = np.array([int(m[:4]) * 12 + int(m[5:]) for m in months])
    out = []
    for g in goods:
        real = np.log(g.official)
        for i, now in enumerate(number):
            before = np.flatnonzero(number == now - span)
            if not len(before) or np.isnan([g.index[i], g.index[before[0]], real[i], real[before[0]]]).any():
                continue
            b = before[0]
            earlier = np.flatnonzero(number == now - 2 * span)
            out.append(
                {
                    "good": g.good,
                    "region": g.region,
                    "month": months[i],
                    "official": percent(real[i] - real[b]),
                    "ours": percent(g.index[i] - g.index[b]),
                    "everything_rises_alike": percent(packaged[i] - packaged[b]),
                    "it_repeats": percent(real[b] - real[earlier[0]]) if len(earlier) else None,
                }
            )
    return pl.DataFrame(out)


def percent(change: float) -> float:
    return float(np.expm1(change) * 100)


def judge(table: pl.DataFrame, names: tuple[str, ...], seed: int = 0) -> dict[str, dict]:
    """Mean miss in points, over the same rows for everybody, redrawing whole goods."""
    table = table.drop_nulls()
    good = table["good"].to_numpy()
    real = table["official"].to_numpy()
    shared = table.with_columns(
        pl.col("official", *names) - pl.col("official", *names).mean().over("month", "region")
    )
    miss = {n: np.abs(table[n].to_numpy() - real) for n in names}
    kinds = np.unique(good)
    groups = [np.flatnonzero(good == k) for k in kinds]
    rng = np.random.default_rng(seed)
    draws = [
        np.concatenate([groups[i] for i in rng.integers(len(kinds), size=len(kinds))]) for _ in range(2000)
    ]
    out = {}
    for n in names:
        redrawn = np.array([miss[n][d].mean() for d in draws])
        against = np.array([(miss[n][d] - miss["ours"][d]).mean() for d in draws])
        own = shared[n].to_numpy()
        out[n] = {
            "mean_miss": float(miss[n].mean()),
            "mean_miss_95": _ends(redrawn),
            "worse_than_ours_95": _ends(against) if n != "ours" else None,
            "correlation": float(np.corrcoef(table[n], real)[0, 1]),
            "correlation_apart_from_the_common_rise": float(np.corrcoef(own, shared["official"])[0, 1])
            if own.std() > 1e-9
            else None,
        }
    return {"rows": len(real), "goods": len(kinds), "by": out}


def level_gap(goods: list[Good]) -> dict:
    """How far our price is from the official one, good by good, in percent."""
    rows = []
    for g in goods:
        gap = (g.ours / g.official - 1) * 100
        if not np.isnan(gap).all():
            rows.append({"good": g.good, "region": g.region, "gap": float(np.nanmedian(gap))})
    gaps = np.array([r["gap"] for r in rows])
    return {
        "median_gap": float(np.median(np.abs(gaps))),
        "within_10_percent": int((np.abs(gaps) <= 10).sum()),
        "of": len(gaps),
        "bias": float(np.median(gaps)),
        "goods": rows,
    }


def _ends(draws: np.ndarray) -> list[float]:
    return [float(q) for q in np.quantile(draws, (0.025, 0.975))]


__all__ = ["Good", "compare", "index", "judge", "level_gap", "read", "series"]
