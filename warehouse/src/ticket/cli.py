"""The commands of the project. Each one can be run again without breaking anything."""

import argparse
import csv
import json
import os
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from ticket import evaluate, export, official, outline, publish, report

HERE = Path(__file__).resolve().parents[2]
ROOT = HERE.parent
DATA = Path(os.environ.get("TICKET_DATA", ROOT / "data"))
DATABASE = Path(os.environ.get("TICKET_DB", DATA / "ticket.duckdb"))
INDEC = DATA / "indec"
NUMBERS = ROOT / "docs" / "evaluation.json"
PAGE = ROOT / "web" / "public" / "data"
BUENOS_AIRES = ZoneInfo("America/Argentina/Buenos_Aires")


def main() -> None:
    parser = argparse.ArgumentParser(prog="ticket", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("official", help="download what INDEC publishes")
    commands.add_parser("evaluate", help="compare with INDEC and write the report")
    commands.add_parser("report", help="write the report again from the saved numbers")
    commands.add_parser("forecast", help="save the estimate of the month INDEC has not published")
    commands.add_parser("export", help="write the files of the page")
    commands.add_parser("outline", help="download the outline of the country for the map")
    chosen = parser.parse_args()
    {
        "official": get_official,
        "evaluate": run_evaluation,
        "report": write_report,
        "forecast": save_forecast,
        "export": write_page,
        "outline": lambda: outline.write(
            ROOT / "data" / "natural-earth" / "provinces.geojson",
            PAGE / "outline.json",
        ),
    }[chosen.command]()


def get_official() -> None:
    official.download(INDEC)


def run_evaluation() -> None:
    numbers = evaluate.run(DATABASE, INDEC)
    NUMBERS.write_text(json.dumps(numbers, indent=1, ensure_ascii=False) + "\n", "utf-8", newline="\n")
    write_report()


def write_report() -> None:
    numbers = json.loads(NUMBERS.read_text("utf-8"))
    names = {g["good"]: g["name_en"] for g in _table(HERE / "seeds" / "goods.csv")}
    sample = _table(HERE / "checks" / "class_sample.csv")
    judged = sum(row["right"] == "yes" for row in sample), len(sample)
    page = report.write(numbers, names, judged)
    (ROOT / "docs" / "EVALUATION.md").write_text(page, "utf-8", newline="\n")


def save_forecast() -> None:
    """One file per month. It is committed before INDEC publishes, and the date of the commit proves it."""
    numbers = json.loads(NUMBERS.read_text("utf-8"))
    for whole in numbers["index"]["forecast"]:
        month = whole["month"]
        path = ROOT / "forecasts" / f"{month}.json"
        path.parent.mkdir(exist_ok=True)
        content = {
            "month": month,
            "written": f"{datetime.now(BUENOS_AIRES):%Y-%m-%d}",
            "packaged_food_percent": whole["change"],
            "packaged_food_percent_95": whole["change_95"],
            "goods_gba": [
                {
                    "good": g["good"],
                    "change_percent": g["change"],
                    "price": round(g["last_official"] * (1 + g["change"] / 100), 2),
                }
                for g in numbers["goods"]["forecast"]
                if g["month"] == month
            ],
        }
        path.write_text(json.dumps(content, indent=1) + "\n", "utf-8", newline="\n")


def write_page() -> None:
    """Writes the files aside, checks them against the live ones and only then changes them."""
    numbers = json.loads(NUMBERS.read_text("utf-8"))
    aside = ROOT / "data" / "page"
    export.export(DATABASE, numbers, ROOT / "data" / "georef" / "localidades.csv", ROOT / "contracts", aside)
    publish.swap(aside, PAGE)


def _table(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


if __name__ == "__main__":
    main()
