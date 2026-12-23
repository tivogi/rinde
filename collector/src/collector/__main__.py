"""Archives every published day that is missing. Safe to run as often as you like."""

import argparse
import json
import logging
import logging.handlers
import shutil
import sys
from datetime import date
from pathlib import Path

from collector.catalog import CATALOG_URL, DayFile, missing, parse_catalog
from collector.convert import convert
from collector.download import fetch, fetch_json

log = logging.getLogger("collector")
DATA = Path(__file__).resolve().parents[3] / "data"
MIN_FREE_GB = 50


def archived_days(raw: Path) -> dict[date, str]:
    found = {}
    for manifest in raw.glob("date=*/manifest.json"):
        content = json.loads(manifest.read_text("utf-8"))
        found[date.fromisoformat(content["day"])] = content["published"]
    return found


def collect(data: Path, min_free_gb: int = MIN_FREE_GB, limit: int | None = None) -> int:
    raw, incoming = data / "raw", data / "incoming"
    pending = missing(parse_catalog(fetch_json(CATALOG_URL)), archived_days(raw))[:limit]
    log.info("%d day(s) to archive", len(pending))
    failures = 0
    for file in pending:
        free = shutil.disk_usage(data).free / 1e9
        if free < min_free_gb:
            log.error("Only %.0f GB free, below the %d GB limit. Stopping.", free, min_free_gb)
            return 1
        try:
            _archive(file, raw, incoming)
        except Exception:
            # One bad day must not stop the others: they expire too.
            log.exception("%s failed", file.day)
            failures += 1
    return 1 if failures else 0


def _archive(file: DayFile, raw: Path, incoming: Path) -> None:
    # The publication stamp is in the name, so a partial file is never resumed as another day.
    stamp = "".join(c for c in file.published if c.isdigit())
    source = incoming / f"sepa_{stamp}.zip"
    fetch(file.url, file.size, source)
    report = convert(source, file.published, file.day, raw / f"date={file.day}")
    source.unlink()
    log.info(
        "%s archived: %d retailers, %d prices, %d rejected lines, %d unreadable retailers",
        report.day,
        report.retailers,
        report.rows["productos"],
        sum(report.rejected.values()),
        len(report.unreadable),
    )


def main() -> int:
    parser = argparse.ArgumentParser(prog="collector", description=__doc__)
    parser.add_argument("--data", type=Path, default=DATA)
    parser.add_argument("--limit", type=int, help="archive at most this many days")
    args = parser.parse_args()
    args.data.mkdir(parents=True, exist_ok=True)
    handlers: list[logging.Handler] = [
        logging.handlers.RotatingFileHandler(
            args.data / "collector.log", maxBytes=1_000_000, backupCount=3, encoding="utf-8"
        )
    ]
    if sys.stderr:  # absent when Windows runs it without a console
        handlers.append(logging.StreamHandler())
    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s", handlers=handlers
    )
    lock = args.data / "collector.lock"
    try:
        with _exclusive(lock):
            return collect(args.data, limit=args.limit)
    except BlockingIOError:
        log.warning("Another run is in progress")
        return 0
    except Exception:
        log.exception("Run failed")
        return 1


class _exclusive:
    """An operating-system lock, released even if the process is killed."""

    def __init__(self, path: Path):
        self.path = path

    def __enter__(self):
        self.file = self.path.open("a+b")
        self.file.seek(0)
        try:
            if sys.platform == "win32":
                import msvcrt

                msvcrt.locking(self.file.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(self.file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as error:
            self.file.close()
            raise BlockingIOError from error

    def __exit__(self, *_):
        self.file.close()


if __name__ == "__main__":
    raise SystemExit(main())
