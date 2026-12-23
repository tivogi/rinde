"""Reads the official catalogue and decides which days are missing. No files, no network."""

from dataclasses import dataclass
from datetime import date, datetime

CATALOG_URL = "https://datos.produccion.gob.ar/api/3/action/package_show?id=sepa-precios"
WEEKDAYS = {"Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"}


@dataclass(frozen=True, slots=True)
class DayFile:
    url: str
    published: str  # as given by the catalogue, UTC
    size: int

    @property
    def day(self) -> date:
        return datetime.fromisoformat(self.published).date()


def parse_catalog(payload: dict) -> list[DayFile]:
    """The seven daily files, oldest first, because the oldest is the next to disappear."""
    files = [
        DayFile(r["url"], r["last_modified"], int(r["size"]))
        for r in payload["result"]["resources"]
        if r["name"] in WEEKDAYS
    ]
    return sorted(files, key=lambda f: f.published)


def missing(files: list[DayFile], archived: dict[date, str]) -> list[DayFile]:
    """A day is pending when it was never archived or was published again since."""
    return [f for f in files if archived.get(f.day) != f.published]
