"""The comparison of each good with its official price, on numbers whose answer is known."""

import numpy as np
import polars as pl
import pytest

from ticket import goods


def shelf(prices: list[float], branches: list[list[int]]) -> pl.DataFrame:
    """Products that never change price, and how many branches carry each one every month."""
    return pl.DataFrame(
        [
            {"banner": "1", "code": str(i), "at": m, "price": float(np.log(p)), "branches": n}
            for i, (p, carried) in enumerate(zip(prices, branches, strict=True))
            for m, n in enumerate(carried)
        ]
    )


def test_a_price_tag_counts_in_the_month_it_was_there():
    """A chain that opens a hundred branches in the second month says nothing about the first one."""
    cheap = [[1, 100]] * 6
    dear = [[10, 10]] * 6
    level, change = goods.series(shelf([100.0] * 6 + [200.0] * 6, cheap + dear), 2)
    assert level == pytest.approx([200, 100])
    assert change == pytest.approx([0, 0])  # no product moved, whatever the mix does


def good(name: str, ours: list[float], official: list[float], before: dict[str, float]) -> goods.Good:
    months = [f"2026-{m + 1:02d}" for m in range(len(official))]
    history = before | dict(zip(months, official, strict=True))
    return goods.Good(name, "GBA", np.array(ours), np.log(ours), np.array(official), history)


def test_the_rival_that_repeats_knows_what_was_published_before_we_started():
    one = good("oil", [100, 110], [100, 120], {"2025-12": 80.0})
    row = goods.compare([one], ["2026-01", "2026-02"], 1, np.zeros(2)).row(0, named=True)
    assert row["ours"] == pytest.approx(10)
    assert row["official"] == pytest.approx(20)
    assert row["it_repeats"] == pytest.approx(25)


def test_months_are_named_right_across_the_year():
    assert goods._month(2026 * 12 + 1) == "2026-01"
    assert goods._month(2026 * 12 + 1 - 1) == "2025-12"


def test_one_month_is_further_than_the_usual_month():
    """Too dear one month and too cheap the next: right on average, and wrong every time."""
    one = good("oil", [120, 80, 120, 80], [100, 100, 100, 100], {})
    gap = goods.level_gap([one])
    assert gap["median_gap"] == pytest.approx(0)
    assert gap["one_month"] == {"median_gap": pytest.approx(20), "within_10_percent": 0, "of": 4}


def test_each_redraw_is_a_mean_and_moves_goods_and_months():
    name = np.repeat(["a", "b", "c", "d"], 12)
    month = np.tile([f"{m:02d}" for m in range(12)], 4)
    weight = goods.redraw(name, month, 3)
    assert weight.sum(1) == pytest.approx(np.ones(len(weight)))
    of_goods = weight @ np.repeat([0.0, 0.0, 0.0, 1.0], 12)
    of_months = weight @ np.tile([1.0] * 3 + [0.0] * 9, 4)
    assert of_goods.std() > 0.15 and of_months.std() > 0.15
    assert of_goods.mean() == pytest.approx(0.25, abs=0.03) == of_months.mean()
