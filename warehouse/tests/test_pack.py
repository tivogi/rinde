import base64
import random

import pytest

from ticket import pack

MONTHS = [
    {0: [None, (500, 490), (490, 490), None], 2: [(7, 7), (1_250_000, 999_999), None, (9, 9)]},
    {},
]
BRANCHES = [[(2, None), (3, (1200, 1200)), (1, (1190, 1000))]]


def test_the_page_reads_these_same_bytes():
    """`web/tests/pack.test.ts` holds the same two texts."""
    assert base64.b64encode(pack.shard_of_months(MONTHS)) == b"BQDSDwonAB2mlrECkaEPAJuWsQIA"
    assert base64.b64encode(pack.shard_of_branches(BRANCHES)) == b"AgADwSUBKL4B"


def test_what_is_written_reads_back_the_same():
    luck = random.Random(4)

    def price():
        shelf = luck.randint(1, 3_000_000)
        return luck.choice([None, (shelf, shelf), (shelf, luck.randint(1, shelf))])

    goods = [{s: [price() for _ in range(26)] for s in luck.sample(range(10), 4)} for _ in range(40)]
    assert pack.months(pack.shard_of_months(goods), 40, 26) == goods
    runs = [[(luck.randint(1, 40), price()) for _ in range(30)] for _ in range(20)]
    flat = [[pair for times, pair in row for _ in range(times)] for row in runs]
    for row, prices in zip(runs, flat, strict=True):
        assert pack.branches(pack.shard_of_branches([row]), 1, len(prices)) == [prices]


def test_a_price_that_did_not_change_takes_one_byte():
    same = pack.shard_of_months([{0: [(1500, 1500)] * 26}])
    assert len(same) == 1 + 2 + 25


def test_it_refuses_an_offer_that_costs_more_and_a_file_that_does_not_fit():
    with pytest.raises(ValueError):
        pack.shard_of_months([{0: [(100, 101)]}])
    with pytest.raises(ValueError):
        pack.months(pack.shard_of_months(MONTHS), 1, 4)
    with pytest.raises(ValueError):
        pack.branches(pack.shard_of_branches(BRANCHES), 1, 5)
