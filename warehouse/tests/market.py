"""A made-up market, written the way the collector leaves the real one: Parquet by date, and its oddities."""

import csv
import json
from datetime import date
from pathlib import Path

import duckdb

HERE = Path(__file__).resolve().parents[1]
DAYS = [date(2026, 11, 30), date(2026, 12, 1), date(2026, 12, 2)]
STORES = {
    # chain, brand, branch: name, latitude, longitude, province as the source writes it
    ("10", "1", "1"): ("Centro", -34.60, -58.38, "AR-C"),
    ("10", "1", "2"): ("Avellaneda", -34.66, -58.36, "Buenos Aires"),
    ("10", "1", "3"): ("Morón", -34.65, -58.62, "AR-B"),
    ("10", "1", "4"): ("La Plata", -34.92, -57.95, "AR-B"),  # the province, but not Greater Buenos Aires
    ("10", "3", "1"): ("Nueva Córdoba", -31.42, -64.18, "AR-X"),
    ("10", "3", "2"): ("Alta Córdoba", -31.39, -64.19, "AR-C"),  # the code of the capital, 650 km away
    ("10", "3", "3"): ("Güemes", -31.43, -64.20, None),  # nothing written
    ("15", "1", "1"): ("Palermo", -34.58, -58.42, "AR-C"),
    ("15", "1", "2"): ("Lanús", -34.70, -58.39, "AR-B"),
    ("15", "1", "3"): ("Quilmes", -34.72, -58.25, "AR-B"),
}
BROKEN = {  # one chain writes line breaks inside its records, so no reader of CSV takes them
    ("6", "1", "1"): ("Comodin 1", -24.18, -65.30, "AR-Y"),
    ("6", "1", "2"): ("Comodin 2", -24.19, -65.31, "AR-Y"),
}
NOWHERE = ("15", "1", "99")  # it has prices, and no record says where it is
BRANCH = [
    *("id_comercio", "id_bandera", "id_sucursal", "sucursales_nombre", "sucursales_tipo"),
    *("sucursales_calle", "sucursales_numero", "sucursales_latitud", "sucursales_longitud"),
    *("sucursales_observaciones", "sucursales_barrio", "sucursales_codigo_postal", "sucursales_localidad"),
    "sucursales_provincia",
    *(f"sucursales_{d}_horario_atencion" for d in ("lunes", "martes", "miercoles", "jueves", "viernes")),
    *("sucursales_sabado_horario_atencion", "sucursales_domingo_horario_atencion"),
]
PRICE = [
    *("id_comercio", "id_bandera", "id_sucursal", "id_producto", "productos_ean", "productos_descripcion"),
    *("productos_cantidad_presentacion", "productos_unidad_medida_presentacion", "productos_marca"),
    *("productos_precio_lista", "productos_precio_unitario_promo1", "productos_leyenda_promo1"),
]
CHAIN = [
    *("id_comercio", "id_bandera", "comercio_razon_social", "comercio_bandera_nombre"),
    "comercio_ultima_actualizacion",
]


def catalogue() -> list[dict[str, str]]:
    with (HERE / "seeds" / "catalogue.csv").open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))[:40]


OTHERS = {
    # code: description, brand, and the price in each chain that sells it. Nobody chose these for the page.
    "7790000000010": ("SHAMPOO CLASICO", "Marca", {"10": 2000.0, "15": 2200.0}),
    "7790000000027": ("SAL FINA", "Marca", {"10": 700.0}),  # only one company sells it
    "7790000000034": ("CERVEZA RUBIA", "Marca", {"10": 1500.0, "15": 9000.0}),  # the can, and the pack of six
}


def write(raw: Path, day: date, rise: float = 1.0, edition: str = "first") -> None:
    """One day of the market. Product number i costs 1000 + 10 i in every branch, times `rise`."""
    folder = raw / f"date={day}"
    folder.mkdir(parents=True, exist_ok=True)
    chains = sorted({k[:2] for k in (*STORES, *BROKEN)})
    rows = [[*c, "Company", "Brand", f"{day}T09:00:00-03:00"] for c in chains]
    _parquet(folder / "comercio.parquet", CHAIN, rows)
    _parquet(folder / "sucursales.parquet", BRANCH, [_branch(k, v) for k, v in STORES.items()])
    prices = []
    for key in (*STORES, *BROKEN):
        for i, product in enumerate(catalogue()):
            prices.append(_price(key, product, (1000 + 10 * i) * rise))
        for code, (words, brand, asked) in OTHERS.items():
            if key[0] in asked:
                product = {"code": code, "name_es": words}
                prices.append(_price(key, product, asked[key[0]] * rise, brand))
    first, second, third = catalogue()[:3]
    prices.append(_price(NOWHERE, first, 1000))
    at = {(*p[:3], p[3]): i for i, p in enumerate(prices)}
    # An offer for whoever takes one, and another for whoever takes two.
    prices[at["10", "1", "1", first["code"]]][-2:] = ["900", "Precio Exclusivo Online"]
    prices[at["10", "1", "1", second["code"]]][-2:] = ["500", "Llevando 2 unidades"]
    prices[at["10", "1", "1", third["code"]]][-3] = "0"
    _parquet(folder / "productos.parquet", PRICE, prices)
    with (folder / "rejected.txt").open("w", encoding="utf-8", newline="\n") as f:
        for key, value in BROKEN.items():
            whole = "|".join(x or "" for x in _branch(key, value))
            parts = whole.replace(f"{value[1]}|", f"{value[1]}\n|").split("\n")
            f.writelines(f"sucursales\t{part}\n" for part in parts)
        f.write("productos\t6|1|1|7790001000001|1|A; B|1|unidad\n")
    manifest = {"day": str(day), "published": f"{day} {edition}", "rows": {"productos": len(prices)}}
    (folder / "manifest.json").write_text(json.dumps(manifest), "utf-8")


def _branch(key: tuple[str, str, str], value: tuple[str, float, float, str | None]) -> list[str | None]:
    name, lat, lng, province = value
    street = [f"Local {name}", "Supermercado", "Mitre", "100", str(lat), str(lng)]
    return [*key, *street, " ", "Centro", "1000", name, province, *["08:00 a 22:00"] * 7]


def _price(
    key: tuple[str, str, str], product: dict[str, str], price: float, brand: str = "Marca"
) -> list[str | None]:
    words = [product["name_es"], "1", "kg", brand]
    return [*key, product["code"], "1", *words, f"{price:.2f}", None, None]


def _parquet(path: Path, columns: list[str], rows: list[list[str | None]]) -> None:
    with duckdb.connect() as con:
        con.execute(f"create table t ({', '.join(f'{c} varchar' for c in columns)})")
        con.executemany(f"insert into t values ({', '.join('?' * len(columns))})", rows)
        con.execute(f"copy t to '{path.as_posix()}' (format parquet)")
