"""The outline of the country, from Natural Earth (public domain), simplified for the page."""

import json
import urllib.request
from pathlib import Path

import numpy as np

SOURCE = (
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/"
    "ne_10m_admin_1_states_provinces.geojson"
)
COUNTRIES = {"ARG", "FLK"}
TOLERANCE = 0.012  # degrees, a little over a kilometre
SMALLEST = 0.004  # square degrees


def simplify(ring: np.ndarray, tolerance: float) -> np.ndarray:
    """Douglas and Peucker: keeps the points that move the line by more than the tolerance."""
    keep = np.zeros(len(ring), dtype=bool)
    keep[[0, -1]] = True
    pending = [(0, len(ring) - 1)]
    while pending:
        a, b = pending.pop()
        if b - a < 2:
            continue
        inside, start, along = ring[a + 1 : b], ring[a], ring[b] - ring[a]
        length = np.hypot(*along)
        away = inside - start
        far = np.abs(along[0] * away[:, 1] - along[1] * away[:, 0]) / length if length else np.hypot(*away.T)
        k = int(far.argmax())
        if far[k] > tolerance:
            keep[a + 1 + k] = True
            pending += [(a, a + 1 + k), (a + 1 + k, b)]
    return ring[keep]


def area(ring: np.ndarray) -> float:
    x, y = ring.T
    return abs(float(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1)))) / 2


def write(cache: Path, out: Path) -> None:
    if not cache.exists():
        cache.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(SOURCE, timeout=120) as answer:
            cache.write_bytes(answer.read())
    rings = []
    for shape in json.loads(cache.read_text("utf-8"))["features"]:
        if shape["properties"]["adm0_a3"] not in COUNTRIES:
            continue
        kind, parts = shape["geometry"]["type"], shape["geometry"]["coordinates"]
        for part in parts if kind == "MultiPolygon" else [parts]:
            ring = np.array(part[0])[:, :2]
            if area(ring) >= SMALLEST:
                rings.append(np.round(simplify(ring, TOLERANCE), 3).tolist())
    out.write_text(json.dumps(rings, separators=(",", ":")) + "\n", "utf-8", newline="\n")
