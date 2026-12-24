"""The series of the evaluation, on one shelf whose answer is known."""

import numpy as np
import pytest

from ticket.index import Panel
from ticket.measure import Shelf, _changes, _second
from ticket.official import PACKAGED, REGIONS


def shelf(months=16, products=60) -> Shelf:
    """Prices rise 3% each month. The second half of every month is already 1% dearer than the first."""
    rng = np.random.default_rng(3)
    early = rng.normal(7, 1, products)[:, None] + np.arange(months) * 0.03
    price = early + 0.01
    branches = rng.integers(5, 200, price.shape).astype(float)
    nothing = np.zeros(price.shape, dtype=bool)
    panel = Panel(price, np.arange(products) % 4, np.arange(products), branches)
    return Shelf(REGIONS[0], PACKAGED[0], panel, price, early, branches, nothing, nothing)


@pytest.mark.parametrize("name", ["second", "second_with_promo"])
def test_a_steady_rise_is_found_every_month(name):
    assert np.allclose(_second(shelf())[name][1:], 0.03)


def test_the_estimate_of_the_15th_exists_and_uses_the_first_half():
    # The level of the first half against the whole month before: 3% less the 1% of the second half.
    assert np.allclose(_second(shelf())["second_early"][1:], 0.02)
    assert np.allclose(_changes(shelf())["early"][1:], 0.02)


def test_the_estimate_of_the_15th_cannot_see_the_second_half():
    known, later = shelf(), shelf()
    rng = np.random.default_rng(9)
    # Everything that is only known at the end of the last month is changed.
    later.panel.price[:, -1] += rng.normal(0, 1, len(later.panel.price))
    later.panel.branches[:, -1] = rng.integers(5, 200, len(later.panel.price))
    later.doubtful[:20, -1] = True
    later = Shelf(
        later.region, later.food, later.panel, later.with_promo, known.early,
        known.early_branches, known.early_doubtful, later.doubtful,
    )  # fmt: skip
    assert _second(known)["second_early"][-1] == _second(later)["second_early"][-1]
