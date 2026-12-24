import copy
import json
from datetime import date

import pytest

from ticket import daily, publish

D = date.fromisoformat


def test_builds_only_the_missing_days():
    saved = [D("2026-12-20"), D("2026-12-21"), D("2026-12-22")]
    assert daily.window(saved, set(saved)) == []
    assert daily.window(saved, {D("2026-12-20")}) == [
        "--event-time-start",
        "2026-12-21",
        "--event-time-end",
        "2026-12-23",
    ]


def test_counts_the_days_of_silence(tmp_path):
    for name in ("date=2026-12-20", "date=2026-12-18", "notes"):
        (tmp_path / name).mkdir()
    days = daily.saved_days(tmp_path)
    assert days == [D("2026-12-18"), D("2026-12-20")]
    assert daily.silence(days, D("2026-12-23")) == 3
    assert daily.silence([], D("2026-12-23")) > daily.STALE_AFTER


def page(price: int = 1000, branches: int = 10, updated: str = "2026-12-22") -> dict[str, dict]:
    products = [{"code": f"{i:013}"} for i in range(30)]
    shop = {"id": "1", "name": "One", "regular": [[price] * 30]}
    return {
        "index": {"updated": updated, "products": products, "regions": [{"id": "GBA", "file": "gba"}]},
        "gba": {"shops": [shop]},
        "branches": {"branches": [[0]] * branches},
    }


def save(folder, files):
    folder.mkdir(exist_ok=True)
    for name, content in files.items():
        (folder / f"{name}.json").write_text(json.dumps(content), "utf-8")


@pytest.mark.parametrize(
    ("wrong", "reason"),
    [
        (page(price=1400), "moved"),
        (page(branches=5), "branches fell"),
        (page(updated="2026-12-01"), "ends on"),
    ],
)
def test_a_strange_day_leaves_the_page_as_it_was(tmp_path, wrong, reason):
    live, new = tmp_path / "live", tmp_path / "new"
    save(live, page())
    before = {f.name: f.read_bytes() for f in live.iterdir()}
    save(new, wrong)
    with pytest.raises(publish.Refused, match=reason):
        publish.swap(new, live)
    assert {f.name: f.read_bytes() for f in live.iterdir()} == before


def test_a_usual_day_takes_its_place(tmp_path):
    live, new = tmp_path / "live", tmp_path / "new"
    save(live, page())
    usual = copy.deepcopy(page(price=1030, updated="2026-12-23"))
    save(new, usual)
    publish.swap(new, live)
    assert json.loads((live / "index.json").read_text("utf-8"))["updated"] == "2026-12-23"
    assert not list(live.glob("*.part"))
