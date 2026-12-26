"""Every model and every data test, over a made-up market whose right answer is known."""

import json
import os
import subprocess
import sys
from pathlib import Path

import duckdb
import market
import pytest

from ticket import catalog, daily, export, pack

HERE = Path(__file__).resolve().parents[1]


class Market:
    def __init__(self, folder: Path):
        self.folder, self.raw, self.database = folder, folder / "raw", folder / "ticket.duckdb"

    def build(self) -> list[str]:
        """What the daily run does: find out which days are due, and build those."""
        window = daily.window(daily.saved_editions(self.raw), daily.modelled_editions(self.database))
        if window:
            command = [sys.executable, "-c", "from dbt.cli.main import cli; cli()", "build", "--quiet"]
            where = ["--profiles-dir", str(HERE), "--target-path", str(self.folder / "target")]
            # The market sells 40 of the first products of the page, a third of them.
            raw = ["--vars", json.dumps({"raw": self.raw.as_posix(), "enough_products": 0.3})]
            env = os.environ | {"TICKET_DB": str(self.database), "TICKET_MEMORY": "1GB"}
            done = subprocess.run(
                [*command, *where, *raw, *window],
                cwd=HERE,
                env=env,
                capture_output=True,
                text=True,
                check=False,
            )
            assert done.returncode == 0, done.stdout[-3000:]
        return window

    def ask(self, question: str) -> list[tuple]:
        with duckdb.connect(str(self.database), read_only=True) as con:
            return con.sql(question).fetchall()


@pytest.fixture(scope="module")
def built(tmp_path_factory) -> Market:
    made = Market(tmp_path_factory.mktemp("market"))
    for day, rise in zip(market.DAYS, (1.0, 1.1, 1.1), strict=True):
        market.write(made.raw, day, rise)
    made.build()
    return made


def test_every_branch_ends_in_its_region(built):
    found = dict(built.ask(f"select branch, region from stg_branches where day = '{market.DAYS[-1]}'"))
    assert found == {
        "10-1-1": "GBA",
        "10-1-2": "GBA",
        "10-1-3": "GBA",
        "10-1-4": "Pampeana",
        "10-3-1": "Pampeana",
        "10-3-2": "Pampeana",  # it said the capital
        "10-3-3": "Pampeana",  # it said nothing
        "15-1-1": "GBA",
        "15-1-2": "GBA",
        "15-1-3": "GBA",
        "6-1-1": "Noroeste",  # its record came in three pieces
        "6-1-2": "Noroeste",
    }


def test_the_shelf_holds_the_price_and_only_the_offers_for_one_unit(built):
    codes = [p["code"] for p in market.catalogue()]
    rows = built.ask(
        f"""select code, regular, with_promo, branches, branches_on_promo from int_shelf
        where day = '{market.DAYS[0]}' and banner = '10-1' and region = 'GBA'"""
    )
    found = {code: rest for code, *rest in rows}
    assert found[codes[0]] == [1000, 1000, 3, 1]  # the middle branch has no offer
    assert found[codes[1]] == [1010, 1010, 3, 0]  # taking two is not taking one
    assert found[codes[2]] == [1020, 1020, 2, 0]  # a price of zero is no price
    assert found[codes[39]] == [1390, 1390, 3, 0]


def test_the_receipt_has_one_day_for_each_month(built):
    first = market.catalogue()[0]["code"]
    rows = built.ask(
        f"""select month, day, round(regular) from mart_ticket
        where banner = '15-1' and region = 'GBA' and code = '{first}' order by month"""
    )
    assert rows == [("2026-11", market.DAYS[0], 1000), ("2026-12", market.DAYS[2], 1100)]


def test_only_what_two_companies_sell_for_a_similar_price_is_compared(built):
    first = {p["code"] for p in market.catalogue()}
    others = [
        r
        for r in built.ask("select region, code, companies, doubtful from int_compared")
        if r[1] not in first
    ]
    # The salt has one seller, and in the Pampas there is a single company. The beer costs six times more in one
    # of its two, so they do not agree and nobody can tell which one sells the pack.
    assert sorted(others) == [("GBA", "7790000000010", 2, False), ("GBA", "7790000000034", 1, True)]
    prices = built.ask("select month, banner, round(regular), doubtful from mart_goods order by 1, 2")
    assert prices == [("2026-11", "10-1", 2000, False), ("2026-11", "15-1", 2200, False)] + [
        ("2026-12", "10-1", 2200, False),
        ("2026-12", "15-1", 2420, False),
    ]
    branches = built.ask("select branch, code, round(regular) from mart_branch_goods order by 1")
    assert [b[0] for b in branches] == [
        *("10-1-1", "10-1-2", "10-1-3", "10-1-4"),
        *("10-3-1", "10-3-2", "10-3-3"),
    ] + [*("15-1-1", "15-1-2", "15-1-3")]


def test_the_page_gets_the_large_catalogue(built, tmp_path):
    with duckdb.connect(str(built.database), read_only=True) as con:
        goods, first = catalog.read(con, list(export.REGIONS))
        months = ["2026-11", "2026-12"]
        files = list(catalog.month_files(con, goods, "GBA", ["10-1", "15-1"], months, 7))
        near = list(catalog.branch_files(con, goods, ["15-1-2", "10-1-1", "10-1-2"], 7))
    assert [(g.code, g.name.what, g.name.brand, g.size, g.shops) for g in goods] == [
        ("7790000000010", "Shampoo clásico", "Marca", "1 kg", 2)
    ]
    assert len(first) == 118
    [(data, prices)] = files
    assert prices == 4
    assert int.from_bytes(data[:4], "little") == 7
    assert pack.months(data[4:], 1, 2) == [{0: [(2000, 2000), (2200, 2200)], 1: [(2200, 2200), (2420, 2420)]}]
    [(data, prices)] = near
    assert prices == 3
    assert pack.branches(data[4:], 1, 3) == [[(2420, 2420), (2200, 2200), (2200, 2200)]]
    found = catalog.index(goods, list(first.values()), 7)
    assert [g for t in found["types"] for g in t["goods"]] == [
        ["7790000000010", "Shampoo clásico", 0, "1 kg", 1, 2]
    ]


def test_a_corrected_day_is_built_again_and_only_that_one(built):
    assert built.build() == []
    before = built.ask("select day, sum(regular), count(*) from int_shelf group by day order by day")
    market.write(built.raw, market.DAYS[1], 1.2, "second")
    assert built.build() == ["--event-time-start", "2026-12-01", "--event-time-end", "2026-12-02"]
    after = built.ask("select day, sum(regular), count(*) from int_shelf group by day order by day")
    assert (after[0], after[2]) == (before[0], before[2])
    assert after[1][1] == pytest.approx(before[1][1] * 1.2 / 1.1, rel=1e-3)
    assert after[1][2] == before[1][2]
    assert built.build() == []
