"""Converts one daily file to Parquet, keeping every value as the source wrote it.

Each retailer sends three pipe-separated tables that may start with a BOM and end with a
free-text footer. One retailer's mistake never costs the others their day.
"""

import hashlib
import json
import re
import shutil
from dataclasses import asdict, dataclass, field
from pathlib import Path

import duckdb

from collector.source import TABLES, UNREADABLE, Retailer, SourceError, retailers

BOM = b"\xef\xbb\xbf"
FOOTER = re.compile(rb"^\W*(\xc3[\x9a\xba]|\xda|\xfa|u)ltima actualizaci[^:]*:\s*(\S*)", re.IGNORECASE)
WEEK = ("lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo")
COLUMNS = {
    "comercio": (
        "id_comercio|id_bandera|comercio_cuit|comercio_razon_social|comercio_bandera_nombre|"
        "comercio_bandera_url|comercio_ultima_actualizacion|comercio_version_sepa"
    ),
    "sucursales": (
        "id_comercio|id_bandera|id_sucursal|sucursales_nombre|sucursales_tipo|sucursales_calle|"
        "sucursales_numero|sucursales_latitud|sucursales_longitud|sucursales_observaciones|"
        "sucursales_barrio|sucursales_codigo_postal|sucursales_localidad|sucursales_provincia|"
        + "|".join(f"sucursales_{day}_horario_atencion" for day in WEEK)
    ),
    "productos": (
        "id_comercio|id_bandera|id_sucursal|id_producto|productos_ean|productos_descripcion|"
        "productos_cantidad_presentacion|productos_unidad_medida_presentacion|productos_marca|"
        "productos_precio_lista|productos_precio_referencia|productos_cantidad_referencia|"
        "productos_unidad_medida_referencia|productos_precio_unitario_promo1|"
        "productos_leyenda_promo1|productos_precio_unitario_promo2|productos_leyenda_promo2"
    ),
}


class Unexpected(Exception):
    """A retailer changed its columns. Its files are set aside, word for word."""


@dataclass(slots=True)
class Report:
    day: str
    published: str
    source: str
    source_bytes: int
    sha256: str
    retailers: int = 0
    rows: dict[str, int] = field(default_factory=lambda: dict.fromkeys(TABLES, 0))
    rejected: dict[str, int] = field(default_factory=lambda: dict.fromkeys(TABLES, 0))
    # What each retailer says about its own files: when they were written and last updated.
    files: dict[str, dict] = field(default_factory=dict)
    unreadable: list[str] = field(default_factory=list)
    set_aside: dict[str, str] = field(default_factory=dict)


def convert(source: Path, published: str, origin: str, work: Path) -> Report:
    """Fills `work`. Whoever calls decides where the finished day goes."""
    shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True)
    with source.open("rb") as file:
        digest = hashlib.file_digest(file, "sha256").hexdigest()
    report = Report("", published, origin, source.stat().st_size, digest)
    _flatten(source, work, report)
    for table in TABLES:
        _to_parquet(work, table, report)
    shutil.rmtree(work / "spill", ignore_errors=True)
    (work / "manifest.json").write_text(json.dumps(asdict(report), indent=2), "utf-8")
    return report


def _flatten(source: Path, work: Path, report: Report) -> None:
    outputs = {t: (work / f"{t}.csv").open("wb") for t in TABLES}
    outputs["rejected"] = (work / "rejected.txt").open("wb")
    try:
        for retailer in retailers(source):
            report.day = report.day or retailer.day.isoformat()
            if retailer.day.isoformat() != report.day:
                raise SourceError(f"{retailer.folder} does not belong to {report.day}")
            _append(retailer, outputs, report)
    finally:
        for output in outputs.values():
            output.close()
    if report.retailers == 0:
        raise SourceError("No complete retailer found in the file")


def _append(retailer: Retailer, outputs: dict, report: Report) -> None:
    """All three tables of a retailer, or none: on failure the outputs go back to where they were."""
    before = {name: output.tell() for name, output in outputs.items()}
    rows, rejected, files = dict.fromkeys(TABLES, 0), dict.fromkeys(TABLES, 0), {}
    try:
        for table in retailer.tables:
            header = table.lines.readline().removeprefix(BOM).strip().decode("utf-8", "replace")
            if header != COLUMNS[table.name]:
                raise Unexpected(f"{table.name}: {header}")
            footer = _copy(table, outputs, rows, rejected)
            files[table.name] = {"written": table.written, "updated": footer, "rows": rows[table.name]}
        if set(files) != set(TABLES):
            raise EOFError("incomplete")
    except (*UNREADABLE, Unexpected) as problem:
        for name, output in outputs.items():
            output.seek(before[name])
            output.truncate()
        if isinstance(problem, Unexpected):
            report.set_aside[retailer.folder] = str(problem)
        else:
            # Recorded, never filled in: later stages must see the gap.
            report.unreadable.append(retailer.folder)
        return
    report.retailers += 1
    report.files[retailer.folder] = files
    for name in TABLES:
        report.rows[name] += rows[name]
        report.rejected[name] += rejected[name]


def _copy(table, outputs: dict, rows: dict, rejected: dict) -> str | None:
    pipes = COLUMNS[table.name].count("|")
    out, footer, count = outputs[table.name], None, 0
    for line in table.lines:
        if line.count(b"|") == pipes:
            out.write(line.strip(b"\r\n \x00") + b"\n")
            count += 1
            continue
        line = line.strip(b"\r\n \x00")
        if not line:
            continue
        if found := FOOTER.match(line):
            footer = found[2].decode("utf-8", "replace")
            continue
        # Kept word for word: the source is overwritten within a week.
        outputs["rejected"].write(table.name.encode() + b"\t" + line + b"\n")
        rejected[table.name] += 1
    rows[table.name] = count
    return footer


def _to_parquet(work: Path, table: str, report: Report) -> None:
    csv, parquet = work / f"{table}.csv", work / f"{table}.parquet"
    with duckdb.connect() as db:
        db.execute("SET memory_limit='2GB'; SET threads=4; SET preserve_insertion_order=false")
        db.execute(f"SET temp_directory='{(work / 'spill').as_posix()}'")
        db.read_csv(
            csv.as_posix(),
            sep="|",
            header=False,
            columns=dict.fromkeys(COLUMNS[table].split("|"), "VARCHAR"),
            quotechar="",
            escapechar="",
            strict_mode=True,
            na_values="",
        ).write_parquet(parquet.as_posix(), compression="zstd")
        written = db.read_parquet(parquet.as_posix()).count("*").fetchall()[0][0]
    if written != report.rows[table]:
        raise SourceError(f"{table}: read {report.rows[table]} rows, wrote {written}")
    csv.unlink()
