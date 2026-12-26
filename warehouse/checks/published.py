"""Compares prices taken at random from the files of the page with the files the chains published.

It reads the original files with another program (Polars) and none of the models that made the page, except the
one that tells the region of each branch. `python checks/published.py [seed]`, with the data of the collector.
"""

import json
import random
import sys
import zlib
from pathlib import Path

import duckdb
import polars as pl

from ticket import catalog, cli, export, pack

MONTHS, CELLS, BRANCHES = 5, 4000, 3000


def main(seed: int) -> int:
    chance = random.Random(seed)
    index = json.loads((cli.PAGE / "index.json").read_text("utf-8"))
    goods = [g for t in json.loads((cli.PAGE / "goods.json").read_text("utf-8"))["types"] for g in t["goods"]]
    first = [p["code"] for p in index["products"]]
    codes = first + [g[0] for g in goods]
    whole = {
        r["id"]: json.loads((cli.PAGE / f"{r['file']}.json").read_text("utf-8")) for r in index["regions"]
    }
    with duckdb.connect(str(cli.DATABASE), read_only=True) as con:
        con.execute("set threads = 2")
        ids = export.branches_of(con, first, export.official_towns(cli.DATA / "georef" / "localidades.csv"))[
            2
        ]
        places = con.sql(
            "select distinct day, branch, region from stg_branches where region is not null"
        ).pl()

    months = sorted(chance.sample(range(len(index["months"]) - 1), MONTHS - 1)) + [len(index["months"]) - 1]
    cells = []
    while len(cells) < CELLS:
        region = chance.choice(index["regions"])
        s = chance.randrange(len(whole[region["id"]]["shops"]))
        p = chance.randrange(len(codes))
        cells.append((region, s, p, chance.choice(months)))
    asked = [
        (region, s, p, m, *_published(whole, region, s, p, m, index, len(goods))) for region, s, p, m in cells
    ]

    days = {}
    for region, s, p, m, *_ in asked:
        shop = whole[region["id"]]["shops"][s]
        if shop["days"][m]:
            days.setdefault(shop["days"][m], set()).add((shop["id"], codes[p]))
    raw = {day: _raw(day, wanted, places) for day, wanted in days.items()}

    same = empty = alone = 0
    hidden, wrong = [], []
    for region, s, p, m, shelf, offer in asked:
        shop = whole[region["id"]]["shops"][s]
        day = shop["days"][m]
        found = raw[day].get((shop["id"], region["id"], codes[p])) if day else None
        if shelf is None:
            if found is None:
                empty += 1
            elif p >= len(first) and not goods[p - len(first)][4] >> index["regions"].index(region) & 1:
                alone += 1
            else:
                hidden.append((region["id"], shop["name"], codes[p], index["months"][m]["month"], found))
        elif found is None or abs(found[0] - shelf) > 0.51 or abs(min(found) - offer) > 0.51:
            wrong.append(
                (region["id"], shop["name"], codes[p], index["months"][m]["month"], (shelf, offer), found)
            )
        else:
            same += 1
    print(f"{len(asked)} cells of {MONTHS} months: {same} equal, {empty} without a price in both places,")
    print(f"{alone} of a product with no second company in that region, {len(hidden)} left out as doubtful,")
    print(f"{len(wrong)} different")
    for row in hidden[:12]:
        print("  doubtful:", *row)
    for row in wrong[:12]:
        print("  DIFFERENT:", *row)
    return len(wrong) + _branches(chance, ids, codes[len(first) :])


def _published(whole: dict, region: dict, s: int, p: int, m: int, index: dict, goods: int) -> tuple:
    """The shelf price and the one with offers, read as the page reads them."""
    first = len(index["products"])
    if p < first:
        shop = whole[region["id"]]["shops"][s]
        shelf = shop["regular"][m][p]
        return shelf, shop["promo"][m].get(str(p), shelf)
    shard = (p - first) // catalog.SHARD
    path = cli.PAGE / "prices" / region["file"] / f"{shard:03}.bin"
    many = min(catalog.SHARD, goods - shard * catalog.SHARD)
    row = pack.months(_unpacked(path), many, len(index["months"]))[(p - first) % catalog.SHARD].get(s)
    return (row and row[m]) or (None, None)


def _unpacked(path: Path) -> bytes:
    return zlib.decompress(path.read_bytes())[4:]


def _raw(day: str, wanted: set[tuple[str, str]], places: pl.DataFrame) -> dict:
    """The middle price of each product, by shop and region, straight from the file of that day."""
    here = places.filter(pl.col("day").cast(pl.String) == day).select("branch", "region")
    rows = _rows(day, {code for _, code in wanted}).join(here.lazy(), on="branch")
    middle = rows.group_by("shop", "region", "code").agg(pl.col("shelf").median(), pl.col("offer").median())
    return {(s, r, c): (a, b) for s, r, c, a, b in middle.collect().iter_rows() if (s, c) in wanted}


def _rows(day: str, codes: set[str]) -> pl.LazyFrame:
    shelf = pl.col("productos_precio_lista").cast(pl.Float64, strict=False)
    promo = pl.col("productos_precio_unitario_promo1").cast(pl.Float64, strict=False)
    for_one = ~pl.col("productos_leyenda_promo1").str.to_lowercase().str.contains("llevando", literal=True)
    chain = pl.col("id_comercio") + "-" + pl.col("id_bandera")
    return (
        pl.scan_parquet(cli.DATA / "raw" / f"date={day}" / "productos.parquet", hive_partitioning=False)
        .select(
            shop=chain,
            branch=chain + "-" + pl.col("id_sucursal"),
            code=pl.col("id_producto").str.strip_chars(),
            shelf=shelf,
            offer=pl.when((promo > 0) & (promo < shelf) & for_one).then(promo).otherwise(shelf),
        )
        .filter(pl.col("code").is_in(list(codes)) & (pl.col("shelf") > 0))
    )


def _branches(chance: random.Random, ids: list[str], codes: list[str]) -> int:
    """The same for the map: one branch and one product at a time."""
    cells = [(chance.randrange(len(ids)), chance.randrange(len(codes))) for _ in range(BRANCHES)]
    page = json.loads((cli.PAGE / "branches.json").read_text("utf-8"))
    shard: dict[int, list] = {}
    for _, p in cells:
        n = p // catalog.SHARD
        if n not in shard:
            data = _unpacked(cli.PAGE / "branches" / f"{n:03}.bin")
            shard[n] = pack.branches(data, min(catalog.SHARD, len(codes) - n * catalog.SHARD), len(ids))
    asked = [(ids[b], codes[p], page["days"][page["branches"][b][0]], shard[p // catalog.SHARD][p % catalog.SHARD][b])
             for b, p in cells]  # fmt: skip
    found: dict[tuple[str, str], tuple[float, float]] = {}
    for day in {day for *_, day, _ in asked}:
        wanted = {code for _, code, d, _ in asked if d == day}
        near = {branch for branch, _, d, _ in asked if d == day}
        for _, branch, code, shelf, offer in (
            _rows(day, wanted).filter(pl.col("branch").is_in(list(near))).collect().iter_rows()
        ):
            found[branch, code] = (shelf, offer)
    same = empty = hidden = 0
    wrong = []
    for branch, code, _, pair in asked:
        real = found.get((branch, code))
        if pair is None:
            empty += real is None
            hidden += real is not None
        elif real is None or abs(real[0] - pair[0]) > 0.51 or abs(min(real) - pair[1]) > 0.51:
            wrong.append((branch, code, pair, real))
        else:
            same += 1
    print(f"{len(asked)} prices of branches: {same} equal, {empty} without a price in both places,")
    print(f"{hidden} that the page leaves out, {len(wrong)} different")
    for row in wrong[:12]:
        print("  DIFFERENT:", *row)
    return len(wrong)


if __name__ == "__main__":
    sys.exit(main(int(sys.argv[1]) if len(sys.argv) > 1 else 1) > 0)
