"""The compact files with the prices of the large catalogue. `contracts/packed.md` tells their format.

Prices of a product look alike from one month to the next and from one branch to its neighbour, so each one is
written as its difference with the one before, in as few bytes as it needs.
"""

from collections.abc import Iterable, Iterator

Pair = tuple[int, int] | None
"""The shelf price and the price with offers, in pesos. None if it was not reported."""


def shard_of_months(goods: Iterable[dict[int, list[Pair]]]) -> bytes:
    """For each product, the shops that list it (by their place in the region) and their prices by month."""
    out = bytearray()
    for shops in goods:
        _put(out, sum(1 << s for s in shops))
        for s in sorted(shops):
            _prices(out, shops[s])
    return bytes(out)


def shard_of_branches(goods: Iterable[list[tuple[int, Pair]]]) -> bytes:
    """For each product, how many branches in a row ask the same, and what."""
    out = bytearray()
    for runs in goods:
        last = 0
        for length, pair in runs:
            _put(out, length)
            last = _price(out, pair, last)
    return bytes(out)


def months(data: bytes, goods: int, length: int) -> list[dict[int, list[Pair]]]:
    """Reads `shard_of_months` back."""
    numbers = _numbers(data)
    out = []
    for _ in range(goods):
        mask = next(numbers)
        shops = [s for s in range(mask.bit_length()) if mask >> s & 1]
        found: dict[int, list[Pair]] = {}
        for s in shops:
            last, row = 0, []
            for _ in range(length):
                pair = _pair(numbers, last)
                last = pair[0] if pair else last
                row.append(pair)
            found[s] = row
        out.append(found)
    _finished(numbers)
    return out


def branches(data: bytes, goods: int, length: int) -> list[list[Pair]]:
    """Reads `shard_of_branches` back, one price for each branch."""
    numbers = _numbers(data)
    out = []
    for _ in range(goods):
        last, row = 0, []
        while len(row) < length:
            times = next(numbers)
            pair = _pair(numbers, last)
            last = pair[0] if pair else last
            row += [pair] * times
        if len(row) != length:
            raise ValueError("a run goes past the last branch")
        out.append(row)
    _finished(numbers)
    return out


def _prices(out: bytearray, row: list[Pair]) -> None:
    last = 0
    for pair in row:
        last = _price(out, pair, last)


def _price(out: bytearray, pair: Pair, last: int) -> int:
    """Zero for no price. If not, the difference with the last one, and one bit that announces an offer."""
    if pair is None:
        out.append(0)
        return last
    shelf, offer = pair
    if not 0 < offer <= shelf:
        raise ValueError(f"an offer of {offer} on a price of {shelf}")
    step = shelf - last
    step = step * 2 if step >= 0 else -step * 2 - 1
    _put(out, step * 2 + (offer < shelf) + 1)
    if offer < shelf:
        _put(out, shelf - offer)
    return shelf


def _pair(numbers: Iterator[int], last: int) -> Pair:
    code = next(numbers)
    if code == 0:
        return None
    step, is_offer = divmod(code - 1, 2)
    shelf = last + (-(step + 1) // 2 if step % 2 else step // 2)
    return shelf, shelf - next(numbers) if is_offer else shelf


def _put(out: bytearray, value: int) -> None:
    """Seven bits in each byte, lowest first. The eighth says that there is more."""
    while value > 127:
        out.append(value & 127 | 128)
        value >>= 7
    out.append(value)


def _numbers(data: bytes) -> Iterator[int]:
    value = shift = 0
    for byte in data:
        value |= (byte & 127) << shift
        shift += 7
        if byte < 128:
            yield value
            value = shift = 0


def _finished(numbers: Iterator[int]) -> None:
    if next(numbers, None) is not None:
        raise ValueError("there is more in the file than products")
