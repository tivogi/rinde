"""Network access. Resumes interrupted downloads and only accepts the published size."""

import json
import ssl
import time
import urllib.request
from collections.abc import Callable
from pathlib import Path

import truststore

AGENT = {"User-Agent": "changuito-collector/0.1"}
# Windows installs root certificates on demand and Python only sees the installed ones, so the
# operating system does the verification.
TLS = truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
WAITS = (5, 30, 120)


class DownloadError(OSError):
    pass


def with_retries[T](action: Callable[[], T], waits: tuple[int, ...] = WAITS) -> T:
    """Network errors are OSError. Anything else is a bug and must be seen at once."""
    for wait in waits:
        try:
            return action()
        except OSError:
            time.sleep(wait)
    return action()


def fetch_json(url: str) -> dict:
    def read() -> dict:
        with _open(url) as response:
            return json.load(response)

    return with_retries(read)


def fetch(url: str, size: int, target: Path) -> None:
    with_retries(lambda: _fetch_once(url, size, target))


def _open(url: str, headers: dict[str, str] | None = None):
    request = urllib.request.Request(url, headers=AGENT | (headers or {}))
    return urllib.request.urlopen(request, timeout=60, context=TLS)


def _fetch_once(url: str, size: int, target: Path) -> None:
    if target.exists() and target.stat().st_size == size:
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    part = target.with_suffix(".part")
    done = part.stat().st_size if part.exists() else 0
    if done >= size:
        part.unlink()
        done = 0
    with _open(url, {"Range": f"bytes={done}-"} if done else None) as r:
        resumed = r.status == 206
        with part.open("ab" if resumed else "wb") as out:
            while chunk := r.read(1 << 20):
                out.write(chunk)
    if part.stat().st_size != size:
        raise DownloadError(f"Expected {size} bytes, got {part.stat().st_size}")
    part.replace(target)
