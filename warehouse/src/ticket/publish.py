"""Puts a new set of files on the page, unless something in it looks wrong. If it does, the old ones stay."""

import json
import shutil
from datetime import date
from pathlib import Path
from statistics import median

LOST_BRANCHES = 0.2
LOST_PRODUCTS = 0.2
JUMP = 0.2  # of the middle product of a shop, between two exports of the same month or the next one
PATIENCE = 7  # days a shop may be silent before it leaves the page


class Refused(Exception):
    """The new files stay aside, and the message says why."""


def swap(new: Path, live: Path, accept: bool = False) -> list[str]:
    """Checks the new files against the live ones and takes their place. Returns what was accepted."""
    problems = compare(_read(live), _read(new)) if (live / "index.json").exists() else []
    if problems and not accept:
        raise Refused("; ".join(problems))
    files = [file.relative_to(new) for file in new.rglob("*") if file.is_file()]
    for file in files:
        (live / file).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(new / file, live / f"{file}.part")
    for file in files:
        (live / f"{file}.part").replace(live / file)
    for folder in ("prices", "branches"):  # files of products that are no longer compared
        for old in (live / folder).rglob("*.bin"):
            if old.relative_to(live) not in files:
                old.unlink()
    return problems


def compare(old: dict, new: dict) -> list[str]:
    """Reasons to keep the old files."""
    problems = []
    if new["index"]["updated"] < old["index"]["updated"]:
        problems.append(f"the new data ends on {new['index']['updated']}, before {old['index']['updated']}")
    before, after = len(old["branches"]["branches"]), len(new["branches"]["branches"])
    if after < before * (1 - LOST_BRANCHES):
        problems.append(f"branches fell from {before} to {after}")
    was, now = (view["index"].get("whole", {}).get("products", 0) for view in (old, new))
    if now < was * (1 - LOST_PRODUCTS):
        problems.append(f"the products compared fell from {was} to {now}")
    codes = [p["code"] for p in old["index"]["products"]]
    place = {p["code"]: i for i, p in enumerate(new["index"]["products"])}
    for region, content in old["regions"].items():
        shops = {s["id"]: s for s in new["regions"][region]["shops"]}
        for shop in content["shops"]:
            if shop["id"] not in shops:
                silent = _days(new["index"]["updated"], next(d for d in reversed(shop["days"]) if d))
                if silent <= PATIENCE:
                    problems.append(f"{shop['name']} vanished from {region}")
                continue
            was, now = shop["regular"][-1], shops[shop["id"]]["regular"][-1]
            ratios = [
                now[place[code]] / was[i]
                for i, code in enumerate(codes)
                if code in place and was[i] and now[place[code]]
            ]
            if len(ratios) >= 20 and abs(median(ratios) - 1) > JUMP:
                problems.append(f"{shop['name']} in {region} moved {median(ratios) - 1:+.0%}")
    return problems


def _days(now: str, then: str) -> int:
    return (date.fromisoformat(now) - date.fromisoformat(then)).days


def _read(folder: Path) -> dict:
    def load(name: str) -> dict:
        return json.loads((folder / f"{name}.json").read_text("utf-8"))

    index = load("index")
    return {
        "index": index,
        "branches": load("branches"),
        "regions": {r["id"]: load(r["file"]) for r in index["regions"]},
    }
