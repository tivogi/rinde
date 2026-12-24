"""Writes the small files the page reads, and refuses to write one that breaks its contract."""

import csv
import json
from pathlib import Path

import duckdb
import jsonschema
import numpy as np

from ticket import places

REGIONS = {
    "GBA": ("Gran Buenos Aires", "Greater Buenos Aires"),
    "Pampeana": ("Región Pampeana", "The Pampas"),
    "Noroeste": ("Noroeste", "Northwest"),
    "Noreste": ("Noreste", "Northeast"),
    "Cuyo": ("Cuyo", "Cuyo"),
    "Patagonia": ("Patagonia", "Patagonia"),
}
MOST_SHOPS = 10
ENOUGH_PRODUCTS = 0.5  # of the catalogue, on the last month
ENOUGH_BRANCHES = 3
LARGEST = 65_535  # pesos that fit in two bytes


def export(
    database: Path, evaluation: dict, promise: dict | None, towns: Path, contracts: Path, out: Path
) -> None:
    out.mkdir(parents=True, exist_ok=True)
    with duckdb.connect(str(database), read_only=True) as con:
        index = catalogue(con)
        codes = [p["code"] for p in index["products"]]
        months = [m["month"] for m in index["months"]]
        for region in REGIONS:
            content = shops_of(con, region, codes, months)
            _write(out / f"{region.lower()}.json", content, contracts / "region.schema.json")
        branches, prices = branches_of(con, codes, official_towns(towns))
        goods = {
            code: (es, en) for code, es, en in con.sql("select good, name_es, name_en from goods").fetchall()
        }
    _write(out / "index.json", index, contracts / "index.schema.json")
    _write(out / "branches.json", branches, contracts / "branches.schema.json")
    (out / "branches.bin").write_bytes(prices.astype("<u2").tobytes())
    proof = evidence(evaluation, promise, goods)
    _write(out / "evidence.json", proof, contracts / "evidence.schema.json")


def catalogue(con: duckdb.DuckDBPyConnection) -> dict:
    products = con.sql(
        "select code, name_es, name_en, size, aisle, on_the_receipt, in_the_basket from catalogue"
    ).fetchall()
    order = ["pantry", "fresh", "sweets", "drinks", "cleaning", "care"]
    products.sort(key=lambda p: order.index(p[4]))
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
    """The shops with most branches in the region that sell at least half of the catalogue."""
    chosen = con.execute(
        """
        select t.banner, any_value(s.name), max(t.branches), count(*) as products
        from mart_ticket as t inner join shops as s on t.banner = s.banner
        where t.region = $region and t.month = $last and not t.doubtful
        group by t.banner
        having count(*) >= $enough and max(t.branches) >= $branches
        order by max(t.branches) desc, t.banner limit $most
        """,
        {
            "region": region,
            "last": months[-1],
            "enough": ENOUGH_PRODUCTS * len(codes),
            "branches": ENOUGH_BRANCHES,
            "most": MOST_SHOPS,
        },
    ).fetchall()
    place = {c: i for i, c in enumerate(codes)}
    when = {m: i for i, m in enumerate(months)}
    shops = []
    for banner, name, branches, _ in chosen:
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


def branches_of(
    con: duckdb.DuckDBPyConnection, codes: list[str], official: dict[str, str]
) -> tuple[dict, np.ndarray]:
    """Every branch, and a table of prices: branches by products, shelf first and then promotions.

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
    return {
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
    }, prices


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
