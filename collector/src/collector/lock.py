"""An operating-system lock, released even if the process is killed."""

import sys
import time
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

PATIENCE = 2 * 60 * 60


@contextmanager
def exclusive(path: Path, wait: bool = False) -> Iterator[None]:
    deadline = time.monotonic() + (PATIENCE if wait else 0)
    with path.open("a+b") as file:
        while True:
            try:
                _lock(file)
                break
            except OSError as error:
                if time.monotonic() >= deadline:
                    raise BlockingIOError from error
                time.sleep(5)
        yield


def _lock(file) -> None:
    file.seek(0)
    if sys.platform == "win32":
        import msvcrt

        msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
    else:
        import fcntl

        fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
