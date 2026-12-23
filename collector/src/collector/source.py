"""Opens a daily file, whoever saved it, and hands over one retailer at a time.

The Ministry publishes a ZIP of ZIPs. The public archive repackages the same day as one
compressed tar. Everything after this module sees no difference.
"""

import io
import re
import tarfile
import zipfile
import zlib
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, date, datetime
from itertools import groupby
from pathlib import Path, PurePosixPath
from typing import BinaryIO

import zstandard

TABLES = ("comercio", "sucursales", "productos")
DAY = re.compile(r"20\d\d-\d\d-\d\d")
UNREADABLE = (zipfile.BadZipFile, zlib.error, EOFError, NotImplementedError)


class SourceError(RuntimeError):
    """The file as a whole cannot be trusted."""


@dataclass(slots=True)
class Table:
    name: str
    written: str  # when the retailer wrote it, as the file says
    lines: BinaryIO


@dataclass(slots=True)
class Retailer:
    folder: str
    day: date
    tables: Iterator[Table]


def retailers(source: Path) -> Iterator[Retailer]:
    return _from_zip(source) if zipfile.is_zipfile(source) else _from_tar(source)


def _day(name: str) -> date:
    found = DAY.search(name)
    if not found:
        raise SourceError(f"{name} does not say which day it is")
    return date.fromisoformat(found[0])


def _from_zip(source: Path) -> Iterator[Retailer]:
    with zipfile.ZipFile(source) as daily:
        for entry in daily.infolist():
            if entry.filename.lower().endswith(".zip"):
                yield Retailer(entry.filename, _day(entry.filename), _inner(daily, entry))


def _inner(daily: zipfile.ZipFile, entry: zipfile.ZipInfo) -> Iterator[Table]:
    with daily.open(entry) as raw, zipfile.ZipFile(raw) as inner:
        for member in inner.infolist():
            name = PurePosixPath(member.filename).stem.lower()
            if name in TABLES:
                with inner.open(member) as lines:
                    yield Table(name, datetime(*member.date_time).isoformat(), lines)


def _from_tar(source: Path) -> Iterator[Retailer]:
    with (
        source.open("rb") as raw,
        zstandard.ZstdDecompressor().stream_reader(raw) as plain,
        tarfile.open(fileobj=plain, mode="r|") as day,
    ):
        # A retailer's folder and its files always come together.
        entries = (e for e in day if DAY.search(e.name) and "sepa" in e.name)
        for folder, members in groupby(entries, _folder):
            yield Retailer(folder, _day(folder), _files(day, members))


def _folder(entry: tarfile.TarInfo) -> str:
    path = PurePosixPath(entry.name)
    return (path if entry.isdir() else path.parent).name


def _files(day: tarfile.TarFile, members: Iterator[tarfile.TarInfo]) -> Iterator[Table]:
    for member in members:
        name = PurePosixPath(member.name).stem.lower()
        if member.isfile() and name in TABLES:
            written = datetime.fromtimestamp(member.mtime, UTC).replace(tzinfo=None).isoformat()
            yield Table(name, written, io.BufferedReader(day.extractfile(member), 1 << 20))
