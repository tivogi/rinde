"""Every model and every data test, over a made-up market whose right answer is known."""

import json
import os
import subprocess
import sys
from pathlib import Path

import duckdb
import market
import pytest

from ticket import daily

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
            raw = ["--vars", json.dumps({"raw": self.raw.as_posix()})]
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
