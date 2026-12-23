"""Converts one daily archive to Parquet, keeping every value as the source wrote it.

The daily file is a ZIP of ZIPs, one per retailer. Each inner file has three pipe-separated
tables that may start with a BOM and end with a free-text footer.
"""

import json
import re
import shutil
import zipfile
from dataclasses import asdict, dataclass, field
from datetime import date
from pathlib import Path

import duckdb

TABLES = ("comercio", "sucursales", "productos")
BOM = b"\xef\xbb\xbf"
FOOTER = re.compile(rb"^\W*(\xc3[\x9a\xba]|\xda|\xfa|u)ltima actualizaci", re.IGNORECASE)


class ConversionError(RuntimeError):
    pass


@dataclass(slots=True)
class Report:
    day: str
    published: str
    source_bytes: int
    retailers: int = 0
    rows: dict[str, int] = field(default_factory=lambda: dict.fromkeys(TABLES, 0))
    rejected: dict[str, int] = field(default_factory=lambda: dict.fromkeys(TABLES, 0))
    unreadable: list[str] = field(default_factory=list)


def convert(source: Path, published: str, expected: date, target: Path) -> Report:
    """Writes `target` in one step: it either exists complete or does not exist."""
    work = target.with_name(target.name + ".tmp")
    shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True)
    report = Report(expected.isoformat(), published, source.stat().st_size)
    try:
        headers = _flatten(source, expected, work, report)
        for table in TABLES:
            _to_parquet(work, table, headers[table], report)
        (work / "manifest.json").write_text(json.dumps(asdict(report), indent=2), "utf-8")
        _replace(work, target)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return report


def _flatten(source: Path, expected: date, work: Path, report: Report) -> dict[str, bytes]:
    headers: dict[str, bytes] = {}
    outputs = {t: (work / f"{t}.csv").open("wb") for t in TABLES}
    outputs["rejected"] = (work / "rejected.txt").open("wb")
    try:
        with zipfile.ZipFile(source) as daily:
            for entry in daily.infolist():
                if not entry.filename.lower().endswith(".zip"):
                    continue
                if expected.isoformat() not in entry.filename:
                    raise ConversionError(f"{entry.filename} does not belong to {expected}")
                try:
                    with daily.open(entry) as raw, zipfile.ZipFile(raw) as retailer:
                        _append_retailer(retailer, headers, outputs, report)
                except zipfile.BadZipFile:
                    # Recorded, never filled in: later stages must see the gap.
                    report.unreadable.append(entry.filename)
    finally:
        for output in outputs.values():
            output.close()
    if report.retailers == 0 or set(headers) != set(TABLES):
        raise ConversionError("No complete retailer found in the archive")
    return headers


def _append_retailer(retailer: zipfile.ZipFile, headers, outputs, report: Report) -> None:
    members = {Path(n).stem.lower(): n for n in retailer.namelist()}
    if retailer.testzip() is not None or not set(TABLES) <= set(members):
        raise zipfile.BadZipFile("damaged or incomplete retailer")
    for table in TABLES:
        with retailer.open(members[table]) as lines:
            header = lines.readline().removeprefix(BOM).strip()
            if headers.setdefault(table, header) != header:
                raise ConversionError(f"Columns of {table} changed: {header!r}")
            pipes = header.count(b"|")
            for line in lines:
                line = line.strip(b"\r\n \x00")
                if not line or FOOTER.match(line):
                    continue
                if line.count(b"|") != pipes:
                    # Kept word for word: the source is overwritten within a week.
                    outputs["rejected"].write(table.encode() + b"\t" + line + b"\n")
                    report.rejected[table] += 1
                    continue
                outputs[table].write(line + b"\n")
                report.rows[table] += 1
    report.retailers += 1


def _to_parquet(work: Path, table: str, header: bytes, report: Report) -> None:
    csv, parquet = work / f"{table}.csv", work / f"{table}.parquet"
    columns = {name: "VARCHAR" for name in header.decode("utf-8").split("|")}
    with duckdb.connect() as db:
        db.execute("SET memory_limit='4GB'")
        db.execute(f"SET temp_directory='{(work / 'spill').as_posix()}'")
        db.read_csv(
            csv.as_posix(),
            sep="|",
            header=False,
            columns=columns,
            quotechar="",
            escapechar="",
            strict_mode=True,
            na_values="",
        ).write_parquet(parquet.as_posix(), compression="zstd")
        written = db.read_parquet(parquet.as_posix()).count("*").fetchall()[0][0]
    if written != report.rows[table]:
        raise ConversionError(f"{table}: read {report.rows[table]} rows, wrote {written}")
    csv.unlink()


def _replace(work: Path, target: Path) -> None:
    old = target.with_name(target.name + ".old")
    shutil.rmtree(old, ignore_errors=True)
    shutil.rmtree(work / "spill", ignore_errors=True)
    if target.exists():
        target.rename(old)
    work.rename(target)
    shutil.rmtree(old, ignore_errors=True)
