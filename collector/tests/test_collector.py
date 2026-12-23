import io
import json
import tarfile
import zipfile
from datetime import date

import duckdb
import pytest
import zstandard

from collector import __main__ as app
from collector.archive import Archive
from collector.catalog import CatalogError, missing, parse_catalog, parse_history, weekly
from collector.convert import COLUMNS, convert
from collector.download import with_retries
from collector.lock import exclusive
from collector.source import SourceError

DAY = date(2026, 12, 17)
PUBLISHED = "2026-12-17T16:19:18.286113"
FOOT = "\r\n\r\nÚltima actualización: 2026-12-16T18:40:04-03:00\r\n"


def line(table: str, *first: str) -> str:
    """A row with the first values given and the rest empty."""
    return "|".join([*first, *[""] * (COLUMNS[table].count("|") + 1 - len(first))])


def price(shop: str, code: str) -> str:
    return line("productos", shop, "1", "1", code)


def tables(prices: list[str], bom: bool = True, header: str = COLUMNS["productos"]) -> dict[str, bytes]:
    mark = "\ufeff" if bom else ""
    body = {
        "comercio": f"{mark}{COLUMNS['comercio']}\r\n{line('comercio', '1', '1', '30', 'Shop "A"')}{FOOT}",
        "sucursales": f"{mark}{COLUMNS['sucursales']}\r\n{line('sucursales', '1', '1', '1', 'Luján')}",
        "productos": f"{mark}{header}\r\n" + "\r\n".join(prices) + FOOT,
    }
    return {f"{name}.csv": text.encode() for name, text in body.items()}


def zipped(files: dict[str, bytes]) -> bytes:
    body = io.BytesIO()
    with zipfile.ZipFile(body, "w") as z:
        for name, content in files.items():
            z.writestr(name, content)
    return body.getvalue()


def daily(path, *retailers, day: date = DAY):
    """A day as the Ministry publishes it. A retailer can be tables, or raw bytes."""
    bodies = [r if isinstance(r, bytes) else zipped(r) for r in retailers]
    path.write_bytes(zipped({f"{day}/sepa_{i}_{day}.zip": b for i, b in enumerate(bodies)}))
    return path


def repackaged(path, *retailers, day: date = DAY):
    """The same day as the public archive keeps it. None is a retailer whose files were lost."""
    plain = io.BytesIO()
    with tarfile.open(fileobj=plain, mode="w") as t:
        folder = tarfile.TarInfo(f"./{day}")
        folder.type = tarfile.DIRTYPE
        t.addfile(folder)
        for i, files in enumerate(retailers):
            folder = tarfile.TarInfo(f"./{day}/sepa_{i}_{day}")
            folder.type = tarfile.DIRTYPE
            t.addfile(folder)
            for name, content in (files or {}).items():
                entry = tarfile.TarInfo(f"{folder.name}/{name}")
                entry.size, entry.mtime = len(content), 1_797_000_000
                t.addfile(entry, io.BytesIO(content))
    path.write_bytes(zstandard.ZstdCompressor().compress(plain.getvalue()))
    return path


def codes(folder) -> list[tuple]:
    query = f"select id_comercio, id_producto from '{(folder / 'productos.parquet').as_posix()}' order by all"
    return duckdb.sql(query).fetchall()


@pytest.mark.parametrize("package", [daily, repackaged])
def test_keeps_values_exactly_and_records_the_footer(tmp_path, package):
    first = tables([price("1", "0077"), price("1", '"9')])
    source = package(tmp_path / "d", first, tables([price("2", "0079")], bom=False))
    report = convert(source, PUBLISHED, "test", tmp_path / "out")
    assert codes(tmp_path / "out") == [("1", '"9'), ("1", "0077"), ("2", "0079")]
    shops = duckdb.sql(f"from '{(tmp_path / 'out/sucursales.parquet').as_posix()}'").fetchall()
    assert shops[0][3:5] == ("Luján", None)
    assert (report.day, report.retailers) == (str(DAY), 2)
    assert (report.rows["productos"], report.rejected["productos"]) == (3, 0)
    files = next(iter(report.files.values()))
    assert files["productos"]["updated"] == "2026-12-16T18:40:04-03:00"
    assert files["productos"]["rows"] == 2


@pytest.mark.parametrize(("package", "broken"), [(daily, b"not a zip"), (repackaged, None)])
def test_a_broken_retailer_is_named_and_the_rest_survive(tmp_path, package, broken):
    source = package(tmp_path / "d", tables([price("1", "a"), "1|b"]), broken, tables([price("3", "c")]))
    report = convert(source, PUBLISHED, "test", tmp_path / "out")
    assert codes(tmp_path / "out") == [("1", "a"), ("3", "c")]
    assert (tmp_path / "out/rejected.txt").read_bytes() == b"productos\t1|b\n"
    assert len(report.unreadable) == 1 and "sepa_1" in report.unreadable[0]


def test_a_retailer_that_changes_its_columns_leaves_no_trace_in_the_tables(tmp_path):
    changed = tables([price("2", "b")], header="id|new")
    changed["zz.csv"] = b"ignored"
    source = daily(tmp_path / "d", tables([price("1", "a")]), changed, tables([price("3", "c")]))
    report = convert(source, PUBLISHED, "test", tmp_path / "out")
    assert codes(tmp_path / "out") == [("1", "a"), ("3", "c")]
    assert report.rows["sucursales"] == 2
    assert list(report.set_aside.values()) == ["productos: id|new"]


def test_a_file_that_mixes_days_or_has_nobody_is_refused(tmp_path):
    one, two = tables([price("1", "a")]), date(2026, 12, 10)
    mixed = tmp_path / "mixed"
    mixed.write_bytes(zipped({f"a_{DAY}.zip": zipped(one), f"b_{two}.zip": zipped(one)}))
    for source in (mixed, daily(tmp_path / "empty", b"not a zip")):
        with pytest.raises(SourceError):
            convert(source, PUBLISHED, "test", tmp_path / "out")


WEEK = ["Lunes", "Martes", "Miércoles", "JUEVES", "Viernes ", "Sabado", "Domingo"]


def catalog(names=WEEK, size: int | None = 1) -> dict:
    files = [
        {"name": n, "last_modified": f"2026-12-{14 + i}T16:19", "size": size, "url": n}
        for i, n in enumerate(names)
    ]
    return {"result": {"resources": [{"name": "Metadata", "size": 1}, *reversed(files)]}}


def test_the_catalogue_is_read_oldest_first_and_only_unseen_publications_remain():
    files = parse_catalog(catalog(size=None))
    assert [f.url for f in files] == WEEK
    assert files[0].size is None
    assert missing(files, {f.published for f in files[1:]}) == files[:1]


def test_a_weekday_that_disappears_from_the_catalogue_is_an_error():
    with pytest.raises(CatalogError):
        parse_catalog(catalog(WEEK[:6] + ["Domingos"]))


INDEX = """* lunes, 16/12/2024:
  * a (https://x.test/one.tar.zst) (primera vez)
* miércoles, 18/12/2024:
  * b (https://x.test/two.tar.zst)
  * b (https://x.test/two-again.tar.zst)
* jueves, 26/12/2024:
  * no copy of this one
* viernes, 27/12/2024:
  * c (https://x.test/three.tar.zst)
"""


def test_history_takes_the_wednesday_or_the_nearest_day_and_skips_weeks_already_saved():
    days = parse_history(INDEX)
    assert [d.day for d in days] == [16, 18, 27]
    assert days[date(2024, 12, 18)].published == "two-again.tar.zst"
    until = date(2024, 12, 27)
    assert [d.day for d, _ in weekly(days, until, set())] == [27, 18]
    assert [d.day for d, _ in weekly(days, until, {date(2024, 12, 17)})] == [27]


def finished(archive: Archive, prices: int, published: str) -> None:
    archive.work().mkdir(parents=True)
    manifest = {"day": str(DAY), "published": published, "rows": {"productos": prices}}
    (archive.work() / "manifest.json").write_text(json.dumps(manifest))


@pytest.mark.parametrize(("second", "in_use"), [(1010, "2026-02"), (500, "2026-01")])
def test_a_republished_day_never_destroys_the_other_copy(tmp_path, second, in_use):
    archive = Archive(tmp_path)
    finished(archive, 1000, "2026-01")
    assert archive.store(archive.work())
    finished(archive, second, "2026-02")
    archive.store(archive.work())
    assert [m["published"] for m in archive.manifests()] == [in_use]
    assert archive.publications() == {"2026-01", "2026-02"}


def test_a_run_that_was_cut_does_not_count_as_saved(tmp_path):
    left = tmp_path / "raw/date=2026-12-17.tmp"
    left.mkdir(parents=True)
    (left / "manifest.json").write_text(json.dumps({"day": "2026-12-17", "published": "x"}))
    assert Archive(tmp_path).days() == set()


def test_second_run_downloads_nothing_and_a_bad_day_does_not_stop_the_rest(tmp_path, monkeypatch):
    calls = []

    def fake_fetch(url, size, target):
        calls.append(url)
        target.parent.mkdir(parents=True, exist_ok=True)
        if url == "Martes":
            raise OSError("connection lost")
        day = date(2026, 12, 14 + WEEK.index(url))
        broken = [b"not a zip"] if url == "Domingo" else []
        daily(target, tables([price("1", "a")]), *broken, day=day)

    monkeypatch.setattr(app, "fetch_json", lambda _: catalog())
    monkeypatch.setattr(app, "fetch", fake_fetch)
    assert app.collect(tmp_path, min_free_gb=0) == 1
    assert calls == WEEK
    assert list((tmp_path / "incoming").iterdir()) == []
    # The file with an unreadable retailer is kept: it might be read some day.
    assert len(list((tmp_path / "kept").iterdir())) == 1
    assert app.collect(tmp_path, min_free_gb=0) == 1
    assert calls == [*WEEK, "Martes"]
    assert app.status(tmp_path, date(2026, 12, 21)) == 0
    assert app.status(tmp_path, date(2026, 12, 25)) == 1


def test_stops_before_filling_the_disk(tmp_path, monkeypatch):
    monkeypatch.setattr(app, "fetch_json", lambda _: catalog())
    monkeypatch.setattr(app, "fetch", lambda *_: pytest.fail("must not download"))
    assert app.collect(tmp_path, min_free_gb=10**9) == 1


def test_two_runs_never_overlap(tmp_path):
    with exclusive(tmp_path / "lock"), pytest.raises(BlockingIOError), exclusive(tmp_path / "lock"):
        pytest.fail("must not enter")
    with exclusive(tmp_path / "lock"):
        pass


def test_network_errors_are_retried_and_bugs_are_not():
    attempts = []

    def flaky():
        attempts.append(1)
        if len(attempts) < 3:
            raise OSError("connection lost")
        return "done"

    assert with_retries(flaky, waits=(0, 0)) == "done"
    with pytest.raises(OSError):
        with_retries(lambda: (_ for _ in ()).throw(OSError()), waits=(0,))
    with pytest.raises(KeyError):
        with_retries(lambda: {}["missing"], waits=(0,))
