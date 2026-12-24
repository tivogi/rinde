"""The formula on small shelves whose answer is known."""

import numpy as np
import pytest

from ticket import index
from ticket.index import Panel, branch_weights, equal_weights, levels, matched, movement


def shelf(products=60, months=5, monthly=0.02, seed=0, retailers=3) -> Panel:
    rng = np.random.default_rng(seed)
    own = rng.normal(7, 1, products)[:, None]
    price = own + np.arange(months) * monthly
    return Panel(price, np.arange(products) % retailers, np.arange(products), np.ones(price.shape))


def test_a_steady_rise_is_measured_exactly():
    panel = shelf()
    assert np.allclose(levels(panel.price, equal_weights(panel)), np.arange(5) * 0.02)
    assert movement(panel, equal_weights(panel), 4) == pytest.approx(0.02)


def test_a_cheap_brand_that_arrives_does_not_lower_the_index():
    panel = shelf()
    price = panel.price.copy()
    price[:30, :4] = np.nan  # half of the shelf is new this month
    price[:30, 4] -= 3
    new = Panel(price, panel.retailer, panel.product, panel.branches)
    assert movement(new, equal_weights(new), 4) == pytest.approx(0.02)


def test_an_offer_that_ends_leaves_no_trace():
    """A chain of matched pairs drifts when a product leaves the shelf while it is on offer."""
    flat = shelf(monthly=0.0)
    price = flat.price.copy()
    price[:20, 1] -= 0.3  # on offer
    price[:20, 2] = np.nan  # sold out
    offer = Panel(price, flat.retailer, flat.product, flat.branches)
    w = equal_weights(offer)
    chained = sum(matched(offer, w, m) for m in range(1, 5))
    assert chained < -0.05
    assert levels(offer.price, w)[-1] == pytest.approx(0, abs=1e-9)


def test_a_large_retailer_does_not_drown_a_small_one():
    panel = shelf(products=100)
    retailer = np.array([0] * 90 + [1] * 10)
    price = np.concatenate([panel.price[:90] * 0 + 5, panel.price[90:]])  # only the small one moves
    branches = np.where(retailer == 0, 900, 100)[:, None] * np.ones(price.shape)
    mixed = Panel(price, retailer, panel.product, branches)
    assert movement(mixed, equal_weights(mixed), 4) == pytest.approx(0.01)
    assert movement(mixed, branch_weights(mixed), 4) == pytest.approx(0.002)


def test_months_after_the_one_measured_change_nothing():
    panel = shelf(months=8)
    noisy = Panel(
        panel.price + np.random.default_rng(1).normal(0, 0.1, panel.price.shape),
        panel.retailer,
        panel.product,
        panel.branches,
    )
    before = movement(noisy, equal_weights(noisy), 5)
    future = noisy.price.copy()
    future[:, 6:] = 99.0
    changed = Panel(future, noisy.retailer, noisy.product, noisy.branches)
    assert movement(changed, equal_weights(changed), 5) == before


def test_too_few_products_give_no_number():
    panel = shelf(products=index.FEW - 1)
    assert np.isnan(movement(panel, equal_weights(panel), 3))
    assert np.isnan(matched(panel, equal_weights(panel), 3))


def test_chained_index_does_not_drift_when_products_leave_and_come_back():
    rng = np.random.default_rng(3)
    rise = np.cumsum(np.full(30, 0.02))
    price = rng.normal(7, 1, (400, 1)) + rise + rng.normal(0, 0.01, (400, 30))
    price[rng.random(price.shape) < 0.4] = np.nan
    panel = Panel(price, np.zeros(400, int), np.arange(400), np.full(price.shape, 10))
    found = index.chained(panel, index.tag_weights(panel))
    assert np.abs(found - (rise - rise[0])).max() < 0.005


def test_a_published_month_never_changes_when_new_months_arrive():
    rng = np.random.default_rng(4)
    price = rng.normal(7, 1, (60, 1)) + rng.normal(0, 0.05, (60, 25)).cumsum(1)
    whole = Panel(price, np.zeros(60, int), np.arange(60), np.full(price.shape, 3))
    short = Panel(price[:, :20], whole.retailer, whole.product, whole.branches[:, :20])
    assert np.allclose(
        index.chained(whole, index.tag_weights(whole))[:20], index.chained(short, index.tag_weights(short))
    )
