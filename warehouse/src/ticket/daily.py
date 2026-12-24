"""The run of every day: which days are new or corrected, whether they are recent, and what to build."""

import json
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


def saved_editions(raw: Path) -> dict[date, str]:
    """The edition of each saved day. The source sometimes publishes a day again, corrected."""
    return {
        day: json.loads((raw / f"date={day}" / "manifest.json").read_text("utf-8"))["published"]
        for day in saved_days(raw)
    }


def modelled_editions(database: Path) -> dict[date, str]:
    """The edition of each day that is behind the shelf."""
    if not database.exists():
        return {}
    with duckdb.connect(str(database), read_only=True) as con:
        exists = con.sql(
            "select count(*) from information_schema.tables where table_name = 'int_days'"
        ).fetchall()[0][0]
        return dict(con.sql("select day, edition from int_days").fetchall()) if exists else {}


def window(saved: dict[date, str], modelled: dict[date, str]) -> list[str]:
    """The arguments that make dbt build from the first day that is new or corrected to the last one.

    Days in between are built again, which changes nothing.
    """
    due = sorted(d for d, edition in saved.items() if modelled.get(d) != edition)
    if not due:
        return []
    return ["--event-time-start", str(due[0]), "--event-time-end", str(due[-1] + timedelta(days=1))]
