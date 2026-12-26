"""Writes the small files the page reads, and refuses to write one that breaks its contract."""

import csv
import json
import shutil
import zlib
from pathlib import Path

import duckdb
import jsonschema
import numpy as np

from ticket import catalog, places

REGIONS = {
    "GBA": ("Gran Buenos Aires", "Greater Buenos Aires"),
    "Pampeana": ("Región Pampeana", "The Pampas"),
    "Noroeste": ("Noroeste", "Northwest"),
    "Noreste": ("Noreste", "Northeast"),
    "Cuyo": ("Cuyo", "Cuyo"),
    "Patagonia": ("Patagonia", "Patagonia"),
}
AISLES = [
    *("pantry", "fresh", "frozen", "sweets", "drinks", "alcohol"),
    *("cleaning", "care", "baby", "pets", "home"),
]
LARGEST = 65_535  # pesos that fit in two bytes


def export(
    database: Path, evaluation: dict, promise: dict | None, towns: Path, contracts: Path, out: Path
) -> None:
    for folder in ("prices", "branches"):  # yesterday's catalogue may have had more files
        shutil.rmtree(out / folder, ignore_errors=True)
    out.mkdir(parents=True, exist_ok=True)
    with duckdb.connect(str(database), read_only=True) as con:
        index = catalogue(con)
        codes = [p["code"] for p in index["products"]]
        months = [m["month"] for m in index["months"]]
        regions = {region: shops_of(con, region, codes, months) for region in REGIONS}
        for region, content in regions.items():
            _write(out / f"{region.lower()}.json", content, contracts / "region.schema.json")
        branches, prices, ids = branches_of(con, codes, official_towns(towns))
        goods, first = catalog.read(con, list(REGIONS))
        shops = {region: [s["id"] for s in content["shops"]] for region, content in regions.items()}
        stamp = catalog.stamp(index["updated"], goods, shops)
        found = catalog.index(goods, [first[c] for c in codes], stamp)
        _write(out / "goods.json", found, contracts / "goods.schema.json")
        many = sum(
            catalog.save(
                out / "prices" / region.lower(),
                catalog.month_files(con, goods, region, shops[region], months, stamp),
            )
            for region in REGIONS
        )
        catalog.save(out / "branches", catalog.branch_files(con, goods, ids, stamp))
        index["whole"] = {
            "products": len(codes) + len(goods),
            "prices": many + sum(_listed(content) for content in regions.values()),
            "shard": catalog.SHARD,
            "stamp": stamp,
        }
        goods = {
            code: (es, en) for code, es, en in con.sql("select good, name_es, name_en from goods").fetchall()
        }
    _write(out / "index.json", index, contracts / "index.schema.json")
    _write(out / "branches.json", branches, contracts / "branches.schema.json")
    (out / "branches.bin").write_bytes(zlib.compress(prices.astype("<u2").tobytes(), 9))
    proof = evidence(evaluation, promise, goods)
    _write(out / "evidence.json", proof, contracts / "evidence.schema.json")


def catalogue(con: duckdb.DuckDBPyConnection) -> dict:
    products = con.sql(
        "select code, name_es, name_en, size, aisle, on_the_receipt, in_the_basket from catalogue"
    ).fetchall()
    products.sort(key=lambda p: AISLES.index(p[4]))
    months = con.sql(
        "select month, any_value(month_day) from mart_snapshots group by 1 order by 1"
    ).fetchall()
    days, prices = con.sql("select count(distinct day), sum(prices) from mart_coverage").fetchall()[0]
    return {
        "updated": str(months[-1][1]),
        "days_saved": days,
        "prices_read": int(prices),
        "months": [{"month": m, "day": str(d)} for m, d in months],
        "regions": [{"id": r, "file": r.lower(), "es": es, "en": en} for r, (es, en) in REGIONS.items()],
        "products": [
            {"code": c, "es": es, "en": en, "size": size, "aisle": aisle, "line": line, "start": int(start)}
            for c, es, en, size, aisle, line, start in products
        ],
    }


def shops_of(con: duckdb.DuckDBPyConnection, region: str, codes: list[str], months: list[str]) -> dict:
    """What each shop of the region asked for the first products of the page."""
    chosen = con.execute(
        "select banner, name, branches from mart_shops where region = ? order by place", [region]
    ).fetchall()
    place = {c: i for i, c in enumerate(codes)}
    when = {m: i for i, m in enumerate(months)}
    shops = []
    for banner, name, branches in chosen:
        days: list[str | None] = [None] * len(months)
        regular: list[list[int | None]] = [[None] * len(codes) for _ in months]
        promo: list[dict[str, int]] = [{} for _ in months]
        rows = con.execute(
            """
            select month, day, code, regular, with_promo from mart_ticket
            where region = $region and banner = $banner and not doubtful order by month, code
            """,
            {"region": region, "banner": banner},
        ).fetchall()
        for month, day, code, price, offered in rows:
            m, p = when[month], place[code]
            days[m] = str(day)
            regular[m][p] = round(price)
            if round(offered) != round(price):
                promo[m][str(p)] = round(offered)
        shops.append(
            {
                "id": banner,
                "name": name,
                "branches": branches,
                "days": days,
                "regular": regular,
                "promo": promo,
            }
        )
    return {"region": region, "shops": shops}


def _listed(region: dict) -> int:
    return sum(price is not None for s in region["shops"] for month in s["regular"] for price in month)


def branches_of(
    con: duckdb.DuckDBPyConnection, codes: list[str], official: dict[str, str]
) -> tuple[dict, np.ndarray, list[str]]:
    """Every branch, a table of prices and the ids of the branches, which stay out of the page.

    The table is branches by products, shelf first and then promotions.

    Zero means that the branch does not list it. In the promotions, that the shelf price applies.
    """
    rows = con.sql(
        """
        select t.branch, any_value(t.banner), any_value(t.region), any_value(t.lat), any_value(t.lng),
            any_value(t.town), any_value(t.name), any_value(t.address)
        from mart_branch_ticket as t inner join shops as s on t.banner = s.banner
        group by t.branch
        having count(*) >= 20
        order by any_value(t.region), t.branch
        """
    ).fetchall()
    everybody = len(rows)
    rows = [r for r in rows if _in_the_country(r[3], r[4])]
    names = dict(con.sql("select banner, name from shops").fetchall())
    kinds = sorted({r[1] for r in rows}, key=lambda b: names[b])
    found = [places.town(r[5], r[6]) for r in rows]
    spelling = places.spelled(found, official)
    found = [spelling[t] for t in found]
    towns = sorted(set(found), key=places.key)
    number = {t: i for i, t in enumerate(towns)}
    regions = list(REGIONS)
    at = {r[0]: i for i, r in enumerate(rows)}
    place = {c: i for i, c in enumerate(codes)}
    prices = np.zeros((2, len(rows), len(codes)))
    for branch, code, regular, promo in con.sql(
        "select branch, code, regular, with_promo from mart_branch_ticket"
    ).fetchall():
        if branch in at:
            prices[0, at[branch], place[code]] = round(regular)
            prices[1, at[branch], place[code]] = round(promo) if round(promo) != round(regular) else 0
    usual = np.nanmedian(np.where(prices[0] > 0, prices[0], np.nan), axis=0)
    wrong = (prices[0] > usual * 5) | ((prices[0] > 0) & (prices[0] < usual / 5)) | (prices[0] > LARGEST)
    prices[:, wrong] = 0
    days = dict(
        con.sql("select banner, max(day)::varchar from mart_branch_ticket group by banner").fetchall()
    )
    return (
        {
            "shops": [names[k] for k in kinds],
            "days": [days[k] for k in kinds],
            "towns": towns,
            "regions": regions,
            "misplaced": everybody - len(rows),
            "branches": [
                [
                    kinds.index(r[1]),
                    number[found[i]],
                    regions.index(r[2]),
                    round(r[3], 4),
                    round(r[4], 4),
                    places.street(r[7]),
                ]
                for i, r in enumerate(rows)
            ],
        },
        prices,
        [r[0] for r in rows],
    )


def evidence(evaluation: dict, promise: dict | None, names: dict[str, tuple[str, str]]) -> dict:
    goods, index = evaluation["goods"], evaluation["index"]
    gaps = {g["good"]: g["gap"] for g in goods["price"]["goods"]}

    def change(what: str, span: str) -> dict[str, float]:
        return {n: j["mean_miss"] for n, j in goods["change"][what][span]["by"].items()}

    return {
        "since": goods["whole_period"]["since"],
        "until": goods["whole_period"]["until"],
        "price_gap": goods["price"]["one_month"]["median_gap"],
        "within_10": goods["price"]["one_month"]["within_10_percent"],
        "one_month": change("GBA", "1"),
        "foods": change("foods", "3"),
        "other_goods": change("other_goods", "3"),
        "whole_index": {
            "ours": index["series"]["second"]["mean_miss"],
            "repeat": index["rivals"]["repeat_last_month"]["mean_miss"],
        },
        "goods": [
            {
                "es": names[g["good"]][0],
                "en": names[g["good"]][1],
                "ours": g["ours"],
                "official": g["official"],
                "gap": gaps[g["good"]],
            }
            for g in sorted(goods["whole_period"]["goods"], key=lambda g: -g["official"])
        ],
        "forecast": promise
        and {
            "month": promise["month"],
            "written": promise["written"],
            "goods": [
                {
                    "es": names[g["good"]][0],
                    "en": names[g["good"]][1],
                    "price": round(g["price"]),
                    "change": g["change_percent"],
                }
                for g in promise["goods_gba"]
            ],
        },
    }


def official_towns(path: Path) -> dict[str, str]:
    """The spelling of the national register of towns (Georef). Without the file, the shops' own."""
    if not path.exists():
        return {}
    with path.open(encoding="utf-8") as file:
        names = {row["nombre"] for row in csv.DictReader(file)}
    names |= {places.capitals(n) for n in names if n.isupper()}
    return {places.key(n): n for n in sorted(names) if not n.isupper()}


def _in_the_country(lat: float | None, lng: float | None) -> bool:
    return lat is not None and lng is not None and -56 < lat < -21 and -74 < lng < -53


def _write(path: Path, content: dict, contract: Path) -> None:
    jsonschema.validate(content, json.loads(contract.read_text("utf-8")))
    text = json.dumps(content, ensure_ascii=False, separators=(",", ":"))
    path.write_text(text + "\n", "utf-8", newline="\n")
