import copy
import json
from datetime import date

import pytest

from ticket import daily, forecast, publish

D = date.fromisoformat


def test_builds_the_days_that_are_new_or_corrected():
    saved = {D("2026-12-20"): "a", D("2026-12-21"): "b", D("2026-12-22"): "c"}
    assert daily.window(saved, saved) == []
    new = daily.window(saved, {D("2026-12-20"): "a"})
    assert new == ["--event-time-start", "2026-12-21", "--event-time-end", "2026-12-23"]
    corrected = daily.window(saved | {D("2026-12-20"): "a, again"}, saved)
    assert corrected == ["--event-time-start", "2026-12-20", "--event-time-end", "2026-12-21"]


def test_counts_the_days_of_silence(tmp_path):
    for name in ("date=2026-12-20", "date=2026-12-18", "notes"):
        (tmp_path / name).mkdir()
    days = daily.saved_days(tmp_path)
    assert days == [D("2026-12-18"), D("2026-12-20")]
    assert daily.silence(days, D("2026-12-23")) == 3
    assert daily.silence([], D("2026-12-23")) > daily.STALE_AFTER


def page(
    price: int = 1000, branches: int = 10, updated: str = "2026-12-22", shops: int = 2
) -> dict[str, dict]:
    products = [{"code": f"{i:013}"} for i in range(30)]
    shops = [
        {"id": str(i), "name": f"Shop {i}", "days": [None, "2026-12-22"], "regular": [[price] * 30]}
        for i in range(shops)
    ]
    return {
        "index": {"updated": updated, "products": products, "regions": [{"id": "GBA", "file": "gba"}]},
        "gba": {"shops": shops},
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
        (page(updated="2026-12-28", shops=1), "Shop 1 vanished from GBA"),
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


def test_the_large_catalogue_cannot_shrink_in_silence(tmp_path):
    live, new = page(), page(updated="2026-12-23")
    live["index"]["whole"], new["index"]["whole"] = {"products": 1000}, {"products": 700}
    (problem,) = [p for p in publish.compare(_views(live), _views(new)) if "products" in p]
    assert problem == "the products compared fell from 1000 to 700"
    new["index"]["whole"] = {"products": 900}
    assert publish.compare(_views(live), _views(new)) == []


def test_files_of_prices_that_are_no_longer_written_leave_the_page(tmp_path):
    live, new = tmp_path / "live", tmp_path / "new"
    for folder, count in ((live, 3), (new, 2)):
        save(folder, page())
        (folder / "prices" / "gba").mkdir(parents=True)
        for n in range(count):
            (folder / "prices" / "gba" / f"{n:03}.bin").write_bytes(folder.name.encode())
    publish.swap(new, live)
    assert {f.name: f.read_bytes() for f in (live / "prices" / "gba").iterdir()} == {
        "000.bin": b"new",
        "001.bin": b"new",
    }


def _views(files):
    """The files as `compare` takes them."""
    regions = {r["id"]: files[r["file"]] for r in files["index"]["regions"]}
    return {"index": files["index"], "branches": files["branches"], "regions": regions}


def test_a_shop_that_was_silent_for_long_leaves_by_itself():
    old, new = (publish_view(page(updated=day, shops=n)) for day, n in (("2026-12-22", 2), ("2027-01-02", 1)))
    assert publish.compare(old, new) == []


def test_a_person_can_accept_a_strange_day(tmp_path):
    live, new = tmp_path / "live", tmp_path / "new"
    save(live, page())
    save(new, page(price=1400))
    (live / "outline.json").write_text("[]", "utf-8")
    assert any("moved" in problem for problem in publish.swap(new, live, accept=True))
    assert json.loads((live / "gba.json").read_text("utf-8"))["shops"][0]["regular"][0][0] == 1400
    assert (live / "outline.json").exists()


def publish_view(files):
    return {"index": files["index"], "branches": files["branches"], "regions": {"GBA": files["gba"]}}


def numbers(last_day: str = "2026-12-23", change: float = 2.0, goods: int = 1) -> dict:
    good = {"month": "2026-12", "since": "2026-11", "good": "oil", "change": change, "last_official": 100.0}
    whole = {"month": "2026-12", "since": "2026-11", "change": 1.5, "change_95": [1, 2]}
    return {"last_day": last_day, "index": {"forecast": [whole]}, "goods": {"forecast": [good] * goods}}


def test_an_estimate_is_written_once(tmp_path):
    forecast.save(numbers(), tmp_path, D("2026-12-23"))
    written = (tmp_path / "2026-12.json").read_bytes()
    assert forecast.newest(tmp_path)["goods_gba"] == [{"good": "oil", "change_percent": 2.0, "price": 102.0}]
    said = forecast.save(numbers(change=9.0), tmp_path, D("2027-01-15"))
    assert (tmp_path / "2026-12.json").read_bytes() == written
    assert "written on 2026-12-23" in said[0]


@pytest.mark.parametrize("too_little", [numbers(last_day="2026-12-04"), numbers(goods=0)])
def test_no_estimate_with_too_little_to_go_on(tmp_path, too_little):
    forecast.save(too_little, tmp_path, D("2026-12-05"))
    assert forecast.newest(tmp_path) is None
