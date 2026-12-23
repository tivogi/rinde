"""Where finished days live. A day is never lost to a worse copy of itself."""

import json
import re
import shutil
from datetime import date
from pathlib import Path

FOLDER = re.compile(r"date=(\d{4}-\d\d-\d\d)")
# A republished day with fewer prices than this share of the first is kept, but not used.
WORSE = 0.97


class Archive:
    def __init__(self, data: Path):
        self.raw, self.versions = data / "raw", data / "versions"
        self.incoming, self.kept = data / "incoming", data / "kept"

    def manifests(self, versions: bool = False) -> list[dict]:
        folders = [f for f in self.raw.glob("date=*") if FOLDER.fullmatch(f.name)]
        if versions:
            folders += self.versions.glob("date=*/*")
        return [json.loads((f / "manifest.json").read_text("utf-8")) for f in folders]

    def days(self) -> set[date]:
        return {date.fromisoformat(m["day"]) for m in self.manifests()}

    def publications(self) -> set[str]:
        """Every publication already seen, used or not."""
        return {m["published"] for m in self.manifests(versions=True)}

    def work(self) -> Path:
        return self.incoming / "day.tmp"

    def store(self, work: Path) -> bool:
        """Moves a finished day in. Returns False when an earlier, fuller copy stays in use."""
        new = json.loads((work / "manifest.json").read_text("utf-8"))
        target = self.raw / f"date={new['day']}"
        if not target.exists():
            target.parent.mkdir(parents=True, exist_ok=True)
            work.rename(target)
            return True
        old = json.loads((target / "manifest.json").read_text("utf-8"))
        better = new["rows"]["productos"] >= WORSE * old["rows"]["productos"]
        loser, stamp = (target, old["published"]) if better else (work, new["published"])
        aside = self.versions / target.name / "".join(c for c in stamp if c.isdigit())
        aside.parent.mkdir(parents=True, exist_ok=True)
        shutil.rmtree(aside, ignore_errors=True)
        loser.rename(aside)
        if better:
            work.rename(target)
        return better

    def keep_source(self, source: Path) -> None:
        self.kept.mkdir(parents=True, exist_ok=True)
        source.replace(self.kept / source.name)
