import io
import json
import zipfile
from datetime import date

import duckdb
import pytest

from collector import __main__ as app
from collector.catalog import missing, parse_catalog
from collector.convert import ConversionError, convert
from collector.download import with_retries

DAY = date(2026, 12, 17)
PUBLISHED = "2026-12-17T16:19:18.286113"
FOOT = "\r\n\r\nÚltima actualización: 2026-12-16T18:40:04-03:00"


def retailer(prices: str, bom: bool = True, header: str = "id|ean|price") -> bytes:
    body = io.BytesIO()
    with zipfile.ZipFile(body, "w") as z:
        mark = "\ufeff" if bom else ""
        z.writestr("comercio.csv", f'{mark}id|name\r\n1|Shop "A"{FOOT}')
        z.writestr("sucursales.csv", f"{mark}id|city\r\n1|Luján")
        z.writestr("productos.csv", f"{mark}{header}\r\n{prices}{FOOT}")
    return body.getvalue()


def daily(path, *retailers: bytes, day: date = DAY):
    with zipfile.ZipFile(path, "w") as z:
        for i, body in enumerate(retailers):
            z.writestr(f"{day}/shop-{i}_{day}.zip", body)
    return path


def rows(folder, table="productos"):
    return duckdb.sql(f"from '{(folder / table).as_posix()}.parquet'").fetchall()


def test_keeps_values_exactly_and_drops_bom_and_footer(tmp_path):
    source = daily(
        tmp_path / "d.zip",
        retailer('1|0077|10.50\r\n1|0078|"9'),
        retailer("2|0079|", bom=False),
    )
    report = convert(source, PUBLISHED, DAY, tmp_path / "out")
    assert rows(tmp_path / "out") == [
        ("1", "0077", "10.50"),
        ("1", "0078", '"9'),
        ("2", "0079", None),
    ]
    assert rows(tmp_path / "out", "sucursales")[0] == ("1", "Luján")
    assert (report.retailers, report.rows["productos"], report.rejected["productos"]) == (2, 3, 0)


def test_malformed_lines_and_broken_retailers_are_reported(tmp_path):
    source = daily(tmp_path / "d.zip", retailer("1|a|2\r\n1|b"), b"not a zip")
    report = convert(source, PUBLISHED, DAY, tmp_path / "out")
    assert report.rejected["productos"] == 1
    assert (tmp_path / "out/rejected.txt").read_bytes() == b"productos\t1|b\n"
    assert report.unreadable == [f"{DAY}/shop-1_{DAY}.zip"]


@pytest.mark.parametrize("problem", ["other day", "new columns"])
def test_unexpected_source_leaves_nothing_behind(tmp_path, problem):
    if problem == "other day":
        source = daily(tmp_path / "d.zip", retailer("1|a|2"), day=date(2026, 12, 10))
    else:
        source = daily(
            tmp_path / "d.zip", retailer("1|a|2"), retailer("1|a|2", header="id|x|price")
        )
    with pytest.raises(ConversionError):
        convert(source, PUBLISHED, DAY, tmp_path / "out")
    assert [p.name for p in tmp_path.iterdir()] == ["d.zip"]


def catalog(size: int = 1, published: str = PUBLISHED) -> dict:
    names = [
        ("Viernes", "2026-12-18T16:19:52"),
        ("Jueves", published),
        ("Metadata", "2024-08-20T16:54:55"),
    ]
    return {
        "result": {
            "resources": [{"name": n, "last_modified": p, "size": size, "url": n} for n, p in names]
        }
    }


def test_oldest_day_first_and_republished_days_again():
    files = parse_catalog(catalog())
    assert [f.day.day for f in files] == [17, 18]
    assert [f.day.day for f in missing(files, {DAY: PUBLISHED})] == [18]
    assert [f.day.day for f in missing(files, {DAY: "2026-12-17T10:00:00"})] == [17, 18]


def test_second_run_downloads_nothing_and_a_bad_day_does_not_stop_the_rest(tmp_path, monkeypatch):
    calls = []

    def fake_fetch(url, size, target):
        calls.append(url)
        target.parent.mkdir(parents=True, exist_ok=True)
        if url == "Jueves":
            raise OSError("connection lost")
        daily(target, retailer("1|a|2"), day=date(2026, 12, 18))

    monkeypatch.setattr(app, "fetch_json", lambda _: catalog())
    monkeypatch.setattr(app, "fetch", fake_fetch)
    assert app.collect(tmp_path, min_free_gb=0) == 1
    assert calls == ["Jueves", "Viernes"]
    assert list((tmp_path / "incoming").iterdir()) == []
    assert app.collect(tmp_path, min_free_gb=0) == 1
    assert calls == ["Jueves", "Viernes", "Jueves"]
    manifest = json.loads((tmp_path / "raw/date=2026-12-18/manifest.json").read_text())
    assert manifest["rows"]["productos"] == 1


def test_stops_before_filling_the_disk(tmp_path, monkeypatch):
    monkeypatch.setattr(app, "fetch_json", lambda _: catalog())
    monkeypatch.setattr(app, "fetch", lambda *_: pytest.fail("must not download"))
    assert app.collect(tmp_path, min_free_gb=10**9) == 1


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
