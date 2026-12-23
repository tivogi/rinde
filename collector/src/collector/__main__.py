"""Saves every published day that is missing. Safe to run as often as you like."""

import argparse
import logging
import logging.handlers
import shutil
import sys
from collections.abc import Callable, Iterable
from datetime import date, timedelta
from pathlib import Path

from collector.archive import Archive
from collector.catalog import (
    CATALOG_URL,
    HISTORY_URL,
    DayFile,
    missing,
    parse_catalog,
    parse_history,
    weekly,
)
from collector.convert import convert
from collector.download import fetch, fetch_json, fetch_text
from collector.lock import exclusive

log = logging.getLogger("collector")
DATA = Path(__file__).resolve().parents[3] / "data"
MIN_FREE_GB = 50
STALE_DAYS = 2


def collect(data: Path, min_free_gb: int = MIN_FREE_GB, limit: int | None = None) -> int:
    archive = Archive(data)
    pending = missing(parse_catalog(fetch_json(CATALOG_URL)), archive.publications())[:limit]
    log.info("%d day(s) to save", len(pending))
    return _save_all(archive, pending, "ministry", min_free_gb)


def backfill(data: Path, since: date, min_free_gb: int = MIN_FREE_GB, limit=None) -> int:
    """One day a week from the public archive: enough for monthly averages, gentle on its owner."""
    archive = Archive(data)
    days = {d: f for d, f in parse_history(fetch_text(HISTORY_URL)).items() if d >= since}
    seen = archive.publications()
    pending = [f for _, f in weekly(days, max(days), archive.days()) if f.published not in seen]
    log.info("%d week(s) to recover", len(pending[:limit]))
    return _save_all(archive, pending[:limit], "public archive", min_free_gb)


def _save_all(archive: Archive, files: Iterable[DayFile], origin: str, min_free_gb: int) -> int:
    failures = 0
    for file in files:
        free = shutil.disk_usage(archive.raw.parent).free / 1e9
        if free < min_free_gb:
            log.error("Only %.0f GB free, below the %d GB limit. Stopping.", free, min_free_gb)
            return 1
        try:
            _save(archive, file, origin)
        except Exception:
            # One bad day must not stop the others: they expire too.
            log.exception("%s failed", file.published)
            failures += 1
    return 1 if failures else 0


def _save(archive: Archive, file: DayFile, origin: str) -> None:
    # The publication is in the name, so a partial file is never resumed as another day.
    source = archive.incoming / ("".join(c for c in file.published if c.isalnum()) + ".download")
    fetch(file.url, file.size, source)
    report = convert(source, file.published, origin, archive.work())
    used = archive.store(archive.work())
    if report.unreadable or report.set_aside:
        archive.keep_source(source)
    else:
        source.unlink()
    log.info(
        "%s %s: %d retailers, %d prices, %d rejected lines, %d unreadable, %d set aside",
        report.day,
        "saved" if used else "kept apart, the earlier copy is fuller",
        report.retailers,
        report.rows["productos"],
        sum(report.rejected.values()),
        len(report.unreadable),
        len(report.set_aside),
    )


def status(data: Path, today: date) -> int:
    """Fails when the newest day is too old, so that a silent stop gets noticed."""
    days = Archive(data).days()
    if not days:
        log.error("Nothing saved yet")
        return 1
    age = (today - max(days)).days
    recent = {today - timedelta(days=n) for n in range(1, 8)}
    log.info(
        "%d days saved, %s to %s; %d of the last 7 missing",
        len(days),
        min(days),
        max(days),
        len(recent - days),
    )
    if age > STALE_DAYS:
        log.error("The newest day is %d days old. Files disappear after seven.", age)
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(prog="collector", description=__doc__)
    parser.add_argument("command", nargs="?", default="collect", choices=["collect", "backfill", "status"])
    parser.add_argument("--data", type=Path, default=DATA)
    parser.add_argument("--since", type=date.fromisoformat, default=date(2024, 8, 19))
    parser.add_argument("--limit", type=int, help="save at most this many days")
    args = parser.parse_args()
    args.data.mkdir(parents=True, exist_ok=True)
    _start_log(args.data)
    if args.command == "status":
        return status(args.data, date.today())
    run: Callable[[], int] = (
        (lambda: backfill(args.data, args.since, limit=args.limit))
        if args.command == "backfill"
        else (lambda: collect(args.data, limit=args.limit))
    )
    try:
        # Today's files expire and history does not, so the daily run waits for its turn.
        with exclusive(args.data / "collector.lock", wait=args.command == "collect"):
            return run()
    except BlockingIOError:
        log.warning("Another run is in progress")
        return 0
    except Exception:
        log.exception("Run failed")
        return 1


def _start_log(data: Path) -> None:
    handlers: list[logging.Handler] = [
        logging.handlers.RotatingFileHandler(
            data / "collector.log", maxBytes=1_000_000, backupCount=3, encoding="utf-8"
        )
    ]
    if sys.stderr:  # absent when Windows runs it without a console
        handlers.append(logging.StreamHandler())
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s", handlers=handlers)


if __name__ == "__main__":
    raise SystemExit(main())
