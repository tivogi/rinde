"""The large catalogue: every product that two companies or more sell, with its name, its type and its prices.

The page downloads the names when somebody opens the search, and the prices in files of a few products each.
"""

import zlib
from collections import defaultdict
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path

import duckdb
import numpy as np

from ticket import names, pack

SHARD = 48  # products in each file of prices
TOO_FAR = 3  # times the middle price of the country, for one branch
First = dict[str, tuple[int, int, int]]
"""The type, the regions and the shops of each of the first products of the page."""


@dataclass(frozen=True)
class Good:
    code: str
    name: names.Name
    size: str
    regions: int
    """One bit for each region of the page where it can be compared."""
    shops: int


def read(con: duckdb.DuckDBPyConnection, regions: list[str]) -> tuple[list[Good], First]:
    """Every product but the first ones of the page, by type and then by how many shops sell them.

    A product that no rule can classify stays out: when nobody can tell what "Olivit olv cla" is, it helps nobody.
    """
    said: dict[str, list[names.Said]] = defaultdict(list)
    sizes: dict[str, list[tuple[str, str, float | None, str | None]]] = defaultdict(list)
    for code, retailer, description, brand, amount, unit in con.sql(
        "select code, retailer, description, brand, amount, unit from int_descriptions order by code, retailer"
    ).fetchall():
        said[code].append(names.Said(retailer, description or "", brand or ""))
        sizes[code].append((retailer, description or "", amount, unit))
    where: dict[str, int] = defaultdict(int)
    shops: dict[str, int] = defaultdict(int)
    for region, code, n in con.sql(
        "select region, code, shops from int_compared where not doubtful order by region, code"
    ).fetchall():
        where[code] |= 1 << regions.index(region)
        shops[code] = max(shops[code], n)
    spelling = names.Spelling(s.description for all_said in said.values() for s in all_said)
    first = dict(con.sql("select code, name_es from catalogue").fetchall())
    sold = {code for (code,) in con.sql("select distinct code from mart_goods where not doubtful").fetchall()}
    goods = [
        Good(
            code,
            named := names.named(said[code], spelling),
            _size(named, sizes[code]),
            where[code],
            shops[code],
        )
        for code in sorted(sold - first.keys())
        if code in said
    ]
    goods = [g for g in goods if g.name.kind is not None]
    goods.sort(key=lambda g: (g.name.kind, -g.shops, g.name.what, g.code))
    kinds = {
        code: names.kind_of(said.get(code, []) or [names.Said("", name, "")]) for code, name in first.items()
    }
    return goods, {code: (kind or 0, where.get(code, 0), shops.get(code, 0)) for code, kind in kinds.items()}


def _size(name: names.Name, rows: list[tuple[str, str, float | None, str | None]]) -> str:
    """Things for the home are not sold by weight: 256G is what a phone can hold. And ChangoMás writes 1,2 L as 12L."""
    at_home = name.kind is not None and names.RULES_NOW.types[name.kind]["aisle"] == "home"
    size = names.size_of([r for r in rows if not at_home or r[0] != "11"])
    return "" if at_home and size.endswith("g") else size


def stamp(day: str, goods: list[Good], shops: dict[str, list[str]]) -> int:
    """A number that changes when a file of prices would no longer fit with the catalogue."""
    text = "|".join(
        [day, *(g.code for g in goods), *(f"{r}:{','.join(s)}" for r, s in sorted(shops.items()))]
    )
    return zlib.crc32(text.encode())


def index(goods: list[Good], first: list[tuple[int, int, int]], number: int) -> dict:
    """What `goods.json` says. The place of a product is its place here, after the first ones of the page."""
    types = [{k: t[k] for k in ("aisle", "es", "en")} for t in names.RULES_NOW.types]
    brands = sorted({g.name.brand for g in goods})
    place = {b: i for i, b in enumerate(brands)}
    lists: list[list[list]] = [[] for _ in types]
    for g in goods:
        lists[g.name.kind or 0].append([g.code, g.name.what, place[g.name.brand], g.size, g.regions, g.shops])
    return {
        "stamp": number,
        "brands": brands,
        "first": [list(f) for f in first],
        "types": [{**t, "goods": found} for t, found in zip(types, lists, strict=True)],
    }


def month_files(
    con: duckdb.DuckDBPyConnection,
    goods: list[Good],
    region: str,
    shops: list[str],
    months: list[str],
    number: int,
) -> Iterator[tuple[bytes, int]]:
    """The files of a region, in order, and how many prices each one has."""
    _places(con, "good_at", [g.code for g in goods])
    _places(con, "shop_at", shops)
    _places(con, "month_at", months)
    found = con.execute(
        """
        select g.place as good, s.place as shop, m.place as month,
            round(regular)::integer as shelf, least(round(with_promo), round(regular))::integer as offer
        from mart_goods as p
        inner join good_at as g on p.code = g.name
        inner join shop_at as s on p.banner = s.name
        inner join month_at as m on p.month = m.name
        where p.region = ? and not p.doubtful and round(with_promo) > 0
        """,
        [region],
    ).fetchnumpy()
    prices = np.zeros((2, len(goods), len(shops), len(months)), dtype=np.int32)
    for i, kind in enumerate(("shelf", "offer")):
        prices[i, found["good"], found["shop"], found["month"]] = found[kind]
    for start in range(0, len(goods), SHARD):
        shelf, offer = prices[:, start : start + SHARD]
        listed = [
            {s: _row(shelf[g, s], offer[g, s]) for s in np.flatnonzero(shelf[g].any(axis=1)).tolist()}
            for g in range(len(shelf))
        ]
        yield number.to_bytes(4, "little") + pack.shard_of_months(listed), int((shelf > 0).sum())


def _row(shelf: np.ndarray, offer: np.ndarray) -> list[pack.Pair]:
    return [(a, b) if a else None for a, b in zip(shelf.tolist(), offer.tolist(), strict=True)]


def branch_files(
    con: duckdb.DuckDBPyConnection, goods: list[Good], branches: list[str], number: int
) -> Iterator[tuple[bytes, int]]:
    """What every branch asks for each product. Neighbours in the list tend to ask the same."""
    _places(con, "good_at", [g.code for g in goods])
    _places(con, "branch_at", branches)
    many = SHARD * 40
    for begin in range(0, len(goods), many):
        found = con.execute(
            """
            select g.place - $begin as good, b.place as branch,
                round(regular)::integer as shelf, least(round(with_promo), round(regular))::integer as offer
            from mart_branch_goods as p
            inner join good_at as g on p.code = g.name
            inner join branch_at as b on p.branch = b.name
            where g.place >= $begin and g.place < $begin + $many and round(with_promo) > 0
            """,
            {"begin": begin, "many": many},
        ).fetchnumpy()
        prices = np.zeros((2, min(many, len(goods) - begin), len(branches)), dtype=np.int32)
        for i, kind in enumerate(("shelf", "offer")):
            prices[i, found["good"], found["branch"]] = found[kind]
        for row in range(prices.shape[1]):
            listed = prices[0, row][prices[0, row] > 0]
            usual = np.median(listed) if len(listed) else 0
            wrong = (prices[0, row] > usual * TOO_FAR) | (prices[0, row] < usual / TOO_FAR)
            prices[:, row, wrong] = 0
        for start in range(0, prices.shape[1], SHARD):
            shelf, offer = prices[:, start : start + SHARD]
            data = pack.shard_of_branches(map(_runs, shelf, offer))
            yield number.to_bytes(4, "little") + data, int((shelf > 0).sum())


def _places(con: duckdb.DuckDBPyConnection, table: str, values: list[str]) -> None:
    """The place of each name in a list, as a table to join with."""
    con.execute(
        f"create or replace temp table {table} as select unnest(?) as name, unnest(range(?)) as place",
        [values, len(values)],
    )


def _runs(shelf: np.ndarray, offer: np.ndarray) -> list[tuple[int, pack.Pair]]:
    edges = np.flatnonzero((np.diff(shelf) != 0) | (np.diff(offer) != 0)) + 1
    starts = [0, *edges.tolist()]
    ends = [*edges.tolist(), len(shelf)]
    return [
        (end - start, (int(shelf[start]), int(offer[start])) if shelf[start] else None)
        for start, end in zip(starts, ends, strict=True)
    ]


def save(folder: Path, files: Iterator[tuple[bytes, int]]) -> int:
    """Writes `000.bin` and so on, compressed. Returns how many prices they hold."""
    folder.mkdir(parents=True, exist_ok=True)
    total = 0
    for count, (data, prices) in enumerate(files):
        (folder / f"{count:03}.bin").write_bytes(zlib.compress(data, 9))
        total += prices
    return total
