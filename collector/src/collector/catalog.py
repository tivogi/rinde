"""Decides what to download. No files, no network."""

import re
import unicodedata
from dataclasses import dataclass
from datetime import date, timedelta

CATALOG_URL = "https://datos.produccion.gob.ar/api/3/action/package_show?id=sepa-precios"
WEEKDAYS = {"lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"}
# Kept by hand and for free by one person since August 2024. See docs/CREDITS.md.
HISTORY_URL = "https://raw.githubusercontent.com/catdevnull/sepa-precios-metadata/main/index.md"
ENTRY = re.compile(r"^\* \S+, (\d\d)/(\d\d)/(\d{4})")
LINK = re.compile(r"\((https://[^)\s]+\.tar\.zst)\)")


class CatalogError(RuntimeError):
    pass


@dataclass(frozen=True, slots=True)
class DayFile:
    url: str
    published: str  # what tells one publication from another
    size: int | None = None


def _plain(name: str) -> str:
    folded = unicodedata.normalize("NFKD", name.strip().lower())
    return "".join(c for c in folded if not unicodedata.combining(c))


def parse_catalog(payload: dict) -> list[DayFile]:
    """The seven daily files, oldest first, because the oldest is the next to disappear."""
    found = {
        _plain(r["name"]): DayFile(r["url"], r["last_modified"], int(r["size"] or 0) or None)
        for r in payload["result"]["resources"]
        if _plain(r["name"]) in WEEKDAYS
    }
    if len(found) != 7:
        # Silence here would lose a day for ever, so a renamed file has to be an error.
        raise CatalogError(f"Expected seven weekdays, found {sorted(found)}")
    return sorted(found.values(), key=lambda f: f.published)


def missing(files: list[DayFile], seen: set[str]) -> list[DayFile]:
    return [f for f in files if f.published not in seen]


def parse_history(index: str) -> dict[date, DayFile]:
    """The last copy listed for each day."""
    days: dict[date, DayFile] = {}
    day = None
    for line in index.splitlines():
        if entry := ENTRY.match(line):
            day = date(int(entry[3]), int(entry[2]), int(entry[1]))
        elif day and (link := LINK.search(line)):
            days[day] = DayFile(link[1], link[1].rsplit("/", 1)[1])
    return days


def weekly(days: dict[date, DayFile], until: date, have: set[date]) -> list[tuple[date, DayFile]]:
    """One day per week, newest first: the Wednesday, or the nearest day the archive has."""
    chosen = []
    monday = until - timedelta(days=until.weekday())
    while days and monday + timedelta(days=6) >= min(days):
        week = [monday + timedelta(days=n) for n in (2, 3, 1, 4, 0, 5, 6)]
        monday -= timedelta(days=7)
        if have.isdisjoint(week) and (day := next((d for d in week if d in days), None)):
            chosen.append((day, days[day]))
    return chosen
