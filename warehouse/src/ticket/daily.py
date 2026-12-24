"""The run of every day: which days are new, whether they are recent, and the models they need."""

import re
from datetime import date, timedelta
from pathlib import Path

import duckdb

STALE_AFTER = 2  # days without saving anything: there are five left before the source erases them


def saved_days(raw: Path) -> list[date]:
    found = (re.fullmatch(r"date=(\d{4}-\d{2}-\d{2})", p.name) for p in raw.iterdir())
    return sorted(date.fromisoformat(m[1]) for m in found if m)


def silence(days: list[date], today: date) -> int:
    """Days since something was saved for the last time."""
    return (today - days[-1]).days if days else 999


def modelled_days(database: Path) -> set[date]:
    if not database.exists():
        return set()
    with duckdb.connect(str(database), read_only=True) as con:
        exists = con.sql(
            "select count(*) from information_schema.tables where table_name = 'int_shelf'"
        ).fetchall()[0][0]
        return (
            {row[0] for row in con.sql("select distinct day from int_shelf").fetchall()} if exists else set()
        )


def window(saved: list[date], modelled: set[date]) -> list[str]:
    """The arguments that make dbt build every missing day, and no other. Building a day again is harmless."""
    missing = [d for d in saved if d not in modelled]
    if not missing:
        return []
    return ["--event-time-start", str(missing[0]), "--event-time-end", str(missing[-1] + timedelta(days=1))]
