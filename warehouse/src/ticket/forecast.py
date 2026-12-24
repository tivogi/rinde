"""The estimate of a month before INDEC publishes it. Written once: a promise that can be edited is not one."""

import json
from datetime import date
from pathlib import Path

LATE_ENOUGH = 20  # day of the month. Before that there is too little of the month to estimate it


def save(numbers: dict, folder: Path, today: date) -> list[str]:
    """Writes the months that have no file yet, and says what it did with each one."""
    folder.mkdir(parents=True, exist_ok=True)
    said = []
    for whole in numbers["index"]["forecast"]:
        month = whole["month"]
        path = folder / f"{month}.json"
        goods = [g for g in numbers["goods"]["forecast"] if g["month"] == month]
        if path.exists():
            said.append(f"{month}: written on {_read(path)['written']}, and it stays as it was")
        elif numbers["last_day"] < f"{month}-{LATE_ENOUGH}":
            said.append(f"{month}: too early, the last day saved is {numbers['last_day']}")
        elif not goods:
            said.append(f"{month}: no goods to estimate, nothing written")
        else:
            content = {
                "month": month,
                "written": str(today),
                "goods_since": goods[0]["since"],
                "packaged_food_since": whole["since"],
                "packaged_food_percent": whole["change"],
                "packaged_food_percent_95": whole["change_95"],
                "goods_gba": [
                    {
                        "good": g["good"],
                        "change_percent": g["change"],
                        "price": round(g["last_official"] * (1 + g["change"] / 100), 2),
                    }
                    for g in goods
                ],
            }
            path.write_text(json.dumps(content, indent=1) + "\n", "utf-8", newline="\n")
            said.append(f"{month}: written")
    return said


def newest(folder: Path) -> dict | None:
    files = sorted(folder.glob("????-??.json"))
    return _read(files[-1]) if files else None


def _read(path: Path) -> dict:
    return json.loads(path.read_text("utf-8"))
