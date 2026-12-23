"""What INDEC publishes: price indices by class of food and region, and the weights behind them."""

import csv
import io
import ssl
import urllib.request
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import truststore
import xlrd
from scipy.optimize import nnls

BASE = "https://www.indec.gob.ar/ftp/cuadros/economia/"
FILES = ("serie_ipc_aperturas.csv", "serie_ipc_divisiones.csv")
GOODS = "sh_ipc_precios_promedio.xls"
FOOD = "01"
PACKAGED = ("01.1.1", "01.1.4", "01.1.5", "01.1.8", "01.2.1", "01.2.2")
FRESH = ("01.1.2", "01.1.6", "01.1.7")
REGIONS = ("GBA", "Pampeana", "Noreste", "Noroeste", "Cuyo", "Patagonia")
SMALLEST = 100_000  # bytes. A file shorter than this is an error page


@dataclass(frozen=True)
class Official:
    months: list[str]  # "2016-12", in order
    index: dict[tuple[str, str], np.ndarray]  # (class, region) -> level, one per month
    national: np.ndarray  # all food, whole country
    class_weights: dict[str, dict[str, float]]  # region -> class -> weight inside food
    region_weights: dict[str, float]
    misfit: float  # largest gap between a published level and its rebuilt one, in percent


def download(folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    context = truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    for name, start in (*((f, b"Codigo;") for f in FILES), (GOODS, b"\xd0\xcf\x11\xe0")):
        request = urllib.request.Request(BASE + name, headers={"User-Agent": "ticket-largo/1.0"})
        with urllib.request.urlopen(request, timeout=60, context=context) as answer:
            body = answer.read()
        if len(body) < SMALLEST or not body.startswith(start):
            raise ValueError(f"{name} is not the file it was")
        part = folder / f"{name}.part"
        part.write_bytes(body)
        part.replace(folder / name)


def load(folder: Path) -> Official:
    parts, whole = (_levels((folder / name).read_text("latin-1")) for name in FILES)
    months = sorted({month for month, *_ in parts})
    index = {
        (code, region): np.array([parts[month, code, region] for month in months])
        for code in (FOOD, *PACKAGED, *FRESH)
        for region in REGIONS
    }
    national = np.array([whole[month, FOOD, "Nacional"] for month in months])
    classes = (*PACKAGED, *FRESH)
    class_weights, misfit = {}, 0.0
    for region in REGIONS:
        weights, gap = weigh([index[c, region] for c in classes], index[FOOD, region])
        class_weights[region] = dict(zip(classes, weights, strict=True))
        misfit = max(misfit, gap)
    weights, gap = weigh([index[FOOD, r] for r in REGIONS], national)
    return Official(
        [f"{m[:4]}-{m[4:]}" for m in months],
        index,
        national,
        class_weights,
        dict(zip(REGIONS, weights, strict=True)),
        max(misfit, gap),
    )


def goods(folder: Path) -> dict[tuple[str, str], dict[str, float]]:
    """Average price of each good INDEC shows: (region, name) -> month -> pesos."""
    book = xlrd.open_workbook(folder / GOODS)
    out = {}
    for sheet, first in ((book.sheet_by_name("GBA"), 2), (book.sheet_by_name("Nacional"), 3)):
        months = _header(sheet, first)
        for i in range(6, sheet.nrows):
            name = str(sheet.cell_value(i, first - 2)).strip()
            region = str(sheet.cell_value(i, 0)).strip() if first == 3 else "GBA"
            if first == 3 and region not in REGIONS:
                continue
            prices = {m: sheet.cell_value(i, j) for j, m in months.items()}
            prices = {m: p for m, p in prices.items() if isinstance(p, float)}
            if prices:
                out[region if first == 3 else "GBA, detailed", name] = prices
    return out


MONTHS = [
    "Enero",
    "Febrero",
    "Marzo",
    "Abril",
    "Mayo",
    "Junio",
    "Julio",
    "Agosto",
    "Septiembre",
    "Octubre",
    "Noviembre",
    "Diciembre",
]


def _header(sheet, first: int) -> dict[int, str]:
    """Column -> month. The year is written once, over its first month."""
    out, year = {}, None
    for j in range(first, sheet.ncols):
        above, name = sheet.cell_value(2, j), str(sheet.cell_value(3, j)).strip().capitalize()
        if above != "":
            year = int(str(above).replace("Año", "").replace("*", "").strip().split(".")[0])
        if name in MONTHS:
            out[j] = f"{year}-{MONTHS.index(name) + 1:02d}"
    return out


def weigh(parts: list[np.ndarray], whole: np.ndarray) -> tuple[list[float], float]:
    """The fixed weights that rebuild `whole` from its parts, and the largest gap in percent."""
    # Each month counts the same, however high prices have climbed.
    share = np.stack(parts, axis=1) / whole[:, None]
    weights, _ = nnls(share, np.ones(len(whole)))
    return [float(w) for w in weights], float(np.abs(share @ weights - 1).max() * 100)


def _levels(text: str) -> dict[tuple[str, str, str], float]:
    rows = csv.DictReader(io.StringIO(text), delimiter=";")
    return {
        (r["Periodo"], r["Codigo"].strip(), r["Region"]): float(r["Indice_IPC"].replace(",", "."))
        for r in rows
        if r["Indice_IPC"] not in ("NA", "")
    }
