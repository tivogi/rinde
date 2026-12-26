"""Turns what each chain writes about a product into one name people can read, with written rules only.

The rules live in `rules/`: abbreviations in `words.csv` and `context.csv`, kinds of product in `types.csv`, whole
words with their accents in `spelling.csv`, and brands as their owners write them in `brands.csv`.
"""

import csv
import re
import unicodedata
from collections import Counter, defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from functools import cache, cached_property
from pathlib import Path

RULES = Path(__file__).resolve().parents[2] / "rules"

NO_BRAND = {
    "",
    "SIN MARCA",
    "S/D",
    "S/M",
    "SM",
    "VARIOS",
    "GENERICO",
    "OTROS",
    "OTRAS MARCAS",
    "NO APLICA",
    "S/MARCA",
}
NO_BRAND |= {
    "NO APLICA MARCA",
    "ELABORACION PROPIA",
    "SIN DATOS",
    "MARCA PROPIA",
    "NO DEFINIDA",
    "IMPORTADO",
    "NACIONAL",
}
STORES = re.compile(r"(CARREFOUR|COTO|COOPERATIVA|TOLEDO)\b(?! AGRICOLA)")
"""Their own brands. If another company sells the same code, the brand is a different one."""
SMALL = {
    *("de", "del", "la", "las", "el", "los", "al", "un", "una"),
    *("con", "sin", "y", "e", "o", "en", "para", "por", "a", "x", "sabor", "tipo"),
}
UNITS = r"KGM?|KGR|KILOS?|GRS?|GRM|GRAMOS|G|MLT?|CC|CMQ|CM3|LTS?|LTR|LITROS?|L|UNI|UNID|UNIDS?|UNIDADES|UN|U|MTS?|MT|M|CM|MG"
AMOUNT = re.compile(
    rf"(?:\b[X*]\s*|(?<![\w/]))\d+(?:[.,]\d+)?\s*(?:[X*]\s*\d+(?:[.,]\d+)?\s*)?(?:{UNITS})\b\.?(?:\s*(?:C/U|CU))?"
)
PACKS = re.compile(
    r"(?<![\w/])(?:BOT|BT|PAQ|PCK|PAK|CJA|BSA|DOY|DOYPACK|DP|POU|POUCH|SOB|LAT|EST|POT|PMO|FWP|FCO|BLI|INV|BRK|BJA|"
    r"DOY\s?PACK|DOYPA|TBO|TTB|TIF|SCH|PCH|PET|PVC|BOL|SPR|VDS|TETRA|FLOWPACK|N/F|F/C|X\s*UNID?A?D?|C/U|CU|UNI|UN|UNIDAD|"
    r"GRM|GRS|GR|KGM|CMQ|LTR|LTS|LT|ML|CC|RET)(?![\w/])\.?"
)


CODED = re.compile(r"\s[A-Z/]{1,4}-\d+(?:[.,]\d+)?-\s?[A-Z]+\.?(?=\s|$)")
"""How Cencosud ends a description: PAQ-500-GR."""
CAMEL = re.compile(r"(?<=[a-zñáéíóú]{4})(?=[A-Z][a-zñáéíóú]{3})")
"""ChimichurriEtiquetaNegra."""
ROLLS = re.compile(r"\b\d+\s?MT?S?\s?X\s?\d+\b|\b\d+(?:[.,]\d+)?\s?MT?S?\s?2\b")
"""The metres of a roll of paper: 30MX4, 12 M2."""
WITHOUT = "SAL|AZ|ALAS|GAS|TACC|LACT|SOD|PERF|COLOR|ALCOHOL|CAROZO|CONSERV|GLUT|CHOC|LECHE|VAINI|LIMON|MANI"
GLUED = re.compile(
    r"(?<=[A-Z]{3})(?<!FPS)(?<!SPF)X?\d{2,4}(?:[X*]\d+)?(?:[.,]\d+)?(?:GRS?|G|ML|CC|KG|LTS?|L|UNI?|U)?(?!\w)"
)
"""A size stuck to the word before it: EQUIL250, TAC12X150G."""


@dataclass(frozen=True)
class Said:
    """What one chain writes about one product."""

    retailer: str
    description: str
    brand: str


@dataclass(frozen=True)
class Name:
    what: str
    brand: str
    kind: int | None
    """The place of its type in `Rules.types`, or None if no rule knows it."""


def bare(text: str) -> str:
    """Capitals without accents. The ñ becomes n, as in half of the chains."""
    return "".join(c for c in unicodedata.normalize("NFD", text.upper()) if unicodedata.category(c) != "Mn")


def _table(name: str) -> list[dict[str, str]]:
    with (RULES / name).open(encoding="utf-8", newline="") as file:
        return list(csv.DictReader(file))


class Rules:
    @cached_property
    def words(self) -> dict[str, str]:
        return {row["short"]: row["long"] for row in _table("words.csv")}

    @cached_property
    def context(self) -> list[tuple[re.Pattern[str], str]]:
        return [(re.compile(row["pattern"]), row["instead"]) for row in _table("context.csv")]

    @cached_property
    def types(self) -> list[dict[str, str]]:
        return _table("types.csv")

    @cached_property
    def patterns(self) -> list[re.Pattern[str]]:
        # A pattern ends where a word ends, or its plural does: SOPA is not in SOPAPA, and is in SOPAS.
        return [re.compile(rf"\b(?:{t['pattern']})(?:(?<=\W)|(?:E?S)?(?!\w))") for t in self.types]

    @cached_property
    def accents(self) -> dict[str, str]:
        return {bare(row["word"]): row["word"].upper() for row in _table("spelling.csv")}

    @cached_property
    def brands(self) -> dict[str, str]:
        return {row["written"]: row["brand"] for row in _table("brands.csv")}

    def kind(self, text: str, brand: str = "") -> int | None:
        """What a thing is comes first in its description, so the rule that matches earliest wins.

        A rule can look ahead at the brand, after the @: a snack from Pedigree is for dogs.
        """
        best = None
        for i, pattern in enumerate(self.patterns):
            found = pattern.search(f"{text} @{brand}")
            if found and found.start() > len(text):
                found = None
            if found and (best is None or found.start() < best[0]):
                best = found.start(), i
                if not found.start():
                    break
        return best and best[1]


RULES_NOW = Rules()

ORDER = ("2", "10", "9", "12", "15", "11", "24", "13", "21", "47")
"""The chains from the one that writes best to the one that shortens most. Read once, by hand."""


def expand(text: str) -> str:
    """Capitals, whole words, and neither sizes nor packs."""
    text = CAMEL.sub(" ", text)
    text = re.sub(r"[´`’]", "'", bare(text))
    text = GLUED.sub(" ", ROLLS.sub(" ", CODED.sub(" ", text)))
    text = re.sub(r"\(.*?\)|[\"“”*_|;:]", " ", text)
    words = RULES_NOW.words
    # "C/LECHE", "P/ROPA", "S/GAS", "D/CHOCOLATE"
    text = re.sub(r"\b([SCPDE])\s?/\s?(?=[A-Z])", lambda m: f" {words[m[1] + '/']} ", text)
    # The same without the bar: "TAPA P EMPANADA" and "GALLETA S SAL". In a nappy, P is a size.
    if not re.search(r"\bPA[NÑ]AL|\bTALLE\b", text):
        text = re.sub(r"(?<=\w) P (?=[A-Z]{4})", " PARA ", text)
    text = re.sub(rf"(?<=\w) ([SC]) (?=(?:{WITHOUT})\w*)", lambda m: f" {words[m[1] + '/']} ", text)
    text = PACKS.sub(" ", AMOUNT.sub(" ", text))
    # "ALIM.P" and "SAB.VAINILLA", but not "1.5" nor "O.B"
    text = re.sub(r"(?<=[A-Z]{2})[.,/-](?=[A-Z])|(?<=[A-Z])\.(?=[A-Z]{2})", " ", text)
    out: list[str] = []
    for token in text.split():
        clean = token.strip(".,-/+&'!")
        if not clean or re.fullmatch(r"[X*]|(?!0000$)\d{4,}|0[.,]\d+|X\d{3,}", clean):
            continue
        word = words.get(clean, clean)
        if not out or out[-1] != word:
            out.append(word)
    text = " ".join(out)
    for pattern, instead in RULES_NOW.context:
        text = pattern.sub(instead, text)
    return text


def _rank(retailer: str) -> int:
    return ORDER.index(retailer) if retailer in ORDER else len(ORDER)


def _most(votes: Iterable[tuple[str, str]]) -> str | None:
    """The option with most votes. A tie goes to the chain that writes best."""
    count: Counter[str] = Counter()
    first: dict[str, int] = {}
    for retailer, option in votes:
        count[option] += 1
        first[option] = min(first.get(option, 99), _rank(retailer))
    return min(count, key=lambda o: (-count[o], first[o], o)) if count else None


def brand_of(said: list[Said]) -> str:
    votes = []
    for s in said:
        if STORES.match(bare(s.brand or "")):
            continue
        brand = " ".join(re.sub(r"[´`’]", "'", bare(s.brand or "")).split()).strip(".,-* ")
        if brand and brand not in NO_BRAND and not re.fullmatch(r"[\d\W]+|\w", brand):
            votes.append((s.retailer, brand))
    brand = _most(votes) or ""
    return RULES_NOW.words.get(brand, brand)


@cache
def _marks(brand: str) -> list[str]:
    """Every way to write a brand, the longest first."""
    known = RULES_NOW.brands.get(brand)
    same = {expand(written) for written, proper in RULES_NOW.brands.items() if proper == known}
    return sorted((same | {expand(brand)}) - {""}, key=lambda m: (-len(m), m))


def without(text: str, brand: str) -> str:
    """The words of a description once the brand is out of it, whole or word by word at the edges."""
    marks = _marks(brand)
    if not marks:
        return text
    bared = text
    for mark in marks:
        bared = re.sub(rf"(?<!\S){re.escape(mark)}(?!\S)", " ", bared)
    tight = {mark.replace(" ", "") for mark in marks}
    words = [w for w in bared.split() if w not in tight]
    for mark in tight:  # "RESTAURACIONPLUSBELLE"
        words = [w[: -len(mark)] if len(mark) > 4 and w.endswith(mark) else w for w in words]
    while words and words[-1] in SMALL_WORDS:
        words.pop()
    while len(words) > 1 and words[0] in SMALL_WORDS:
        words.pop(0)
    return " ".join(words)


SMALL_WORDS = {w.upper() for w in SMALL} | {"CON", "SIN"}
FLOURS = {"000", "0000"}
"""How fine a flour is. It looks like a code and it is what people look for."""


def choose(said: list[Said], brand: str, kind: int | None = None) -> str:
    """The description that reads best: whole words, that other chains use too, and neither short nor endless."""
    texts = [(s, without(expand(s.description), brand)) for s in said]
    used = Counter(w for _, text in texts for w in set(text.split()))
    best = ""
    top = -99.0
    for s, text in texts:
        words = text.split()
        if not words:
            continue
        shared = sum(used[w] > 1 for w in words) / len(words)
        odd = sum(
            1
            for w in words
            if w not in SMALL_WORDS and w not in FLOURS and (len(w) < 3 or re.search(r"[./\d]", w))
        )
        cut = sum(1 for w in words if len(w) > 3 and any(o != w and o.startswith(w) for o in used))
        # The title of a book is as long as it is.
        extra = 0 if words[0] == "LIBRO" else abs(len(words) - 4)
        score = -0.35 * _rank(s.retailer) + 2 * shared - 0.9 * odd - 0.9 * cut - 0.25 * extra
        score += 1.5 * (kind is not None and RULES_NOW.kind(text) == kind)  # it says what the thing is
        score -= 3 * (len(words) == 1 and len(used) > 3)
        score += 2 * (not FLOURS.isdisjoint(words))
        if score > top:
            best, top = text, score
    return best


class Spelling:
    """How a word is written, learned from every description at once.

    Accents: `spelling.csv` first, then the way the few chains that use them write each word. Whole words: chains cut
    them to fit ("DESODOR", "MARAV"), so a word that few descriptions use is completed with a longer one that another
    chain writes for the same product.
    """

    def __init__(self, texts: Iterable[str]):
        seen: dict[str, Counter[str]] = defaultdict(Counter)
        self.uses: Counter[str] = Counter()
        for text in texts:
            self.uses.update(set(expand(text).split()))
            if text.isascii():
                continue
            for word in re.findall(r"[^\W\d_]{3,}", text.upper()):
                seen[bare(word)][word] += 1
        self.marked = {
            plain: word
            for plain, count in seen.items()
            for word, times in [max(count.items(), key=lambda c: (c[1], c[0]))]
            if word != plain and times >= 2 and "Ã" not in word and not word.endswith("Ñ")
        } | RULES_NOW.accents

    def word(self, plain: str) -> str:
        if plain in self.marked:
            return self.marked[plain]
        return re.sub(r"(?<![S])(C|S|X)ION$", r"\1IÓN", plain)

    def whole(self, text: str, others: list[str]) -> str:
        """Each cut word, completed with the longer one that another chain uses for the same product."""
        longer = Counter(w for other in others for w in set(other.split()) if w.isalpha())
        out = []
        for word in text.split():
            if word.isalpha() and len(word) > 1 and word not in SMALL_WORDS | KEPT | RULES_NOW.accents.keys():
                found = [w for w in longer if w.startswith(word) and len(w) > len(word) and w != word + "S"]
                best = max(found, key=lambda w: (self.uses[w], w), default=None)
                if best and self.uses[best] > (4 if len(word) > 3 else 1) * self.uses[word]:
                    word = best
            out.append(word)
        return " ".join(w for i, w in enumerate(out) if not i or w != out[i - 1])

    def sentence(self, text: str) -> str:
        """Lower case after the first letter, except for what is not a word: TACC, LED, 4K."""
        words = [self._cased(w) for w in text.split()]
        # Purée comes first or says of what. Elsewhere it is "pure", in English.
        out = re.sub(r"(?<=\w )puré(?! (?:de|tomate|papas?)\b)", "pure", " ".join(words))
        return out[:1].upper() + out[1:]

    def _cased(self, word: str) -> str:
        if word in KEPT or re.search(r"\d", word) or (len(word) > 1 and not re.search(r"[AEIOUY]", word)):
            return word
        return self.word(word).lower()

    def name(self, brand: str) -> str:
        if brand in RULES_NOW.brands:
            return RULES_NOW.brands[brand]
        out = []
        for i, word in enumerate(brand.split()):
            if i and word.lower() in SMALL:
                out.append(word.lower())
            elif len(word) <= 3 and (len(brand) <= 3 or not re.search(r"[AEIOU]", word)):
                out.append(word)
            else:
                out.append(re.sub(r"[^\W\d_]+", lambda m: self.word(m[0]).capitalize(), word))
        return " ".join(out)


KEPT = {
    "TACC",
    "LED",
    "TV",
    "HD",
    "UHD",
    "FHD",
    "UHT",
    "UAT",
    "XG",
    "XXG",
    "XL",
    "XXL",
    "FPS",
    "UV",
    "USB",
    "DVD",
    "SPF",
}


def named(said: list[Said], spelling: Spelling) -> Name:
    said = sorted(said, key=lambda s: (_rank(s.retailer), s.retailer))
    brand = brand_of(said)
    texts = [expand(s.description) for s in said]
    brand = spelling.whole(brand, [bare(s.brand) for s in said] + texts)
    sizes = {m[1] for s in said for m in MEASURE.finditer(bare(s.description)) if m[2] in MEASURES}
    kind = kind_of(said)
    what = " ".join(w for w in choose(said, brand, kind).split() if w not in sizes)
    what = without(spelling.whole(what, texts), brand)
    if not what:
        what, brand = expand(brand) or expand(said[0].description), ""
    return Name(_short(spelling.sentence(what)), spelling.name(brand), kind)


def kind_of(said: list[Said]) -> int | None:
    """The type most chains describe. A chain that wrote nothing any rule knows does not vote."""
    brand = brand_of(said)
    kinds = [
        (s.retailer, str(k)) for s in said if (k := RULES_NOW.kind(expand(s.description), brand)) is not None
    ]
    kind = _most(kinds)
    return None if kind is None else int(kind)


def _short(text: str, most: int = 64) -> str:
    if len(text) <= most:
        return text
    words = text[: most + 1].split()[:-1]
    while words and words[-1].lower() in SMALL:
        words.pop()
    return " ".join(words)


GRAMS = {"KG": 1000, "KGM": 1000, "KGR": 1000, "KGS": 1000, "KILO": 1000, "KILOS": 1000}
GRAMS |= dict.fromkeys(["G", "GR", "GRS", "GRM", "GRAMOS"], 1)
LITRES = {"L": 1000, "LT": 1000, "LTS": 1000, "LTR": 1000, "LITRO": 1000, "LITROS": 1000}
LITRES |= dict.fromkeys(["ML", "MLT", "CC", "CM3", "CMQ"], 1)
PIECES = {
    "U",
    "UN",
    "UNI",
    "UNID",
    "UNIDS",
    "UNIDADES",
    "UNIDAD",
    "SAQ",
    "SAQUITOS",
    "SOBRES",
    "ROLLOS",
    "CAPSULAS",
}
MEASURES = GRAMS.keys() | LITRES.keys() | PIECES
MEASURE = re.compile(r"(?<![\d.,])(\d+(?:[.,]\d+)?|[.,]\d+)\s*-?\s*([A-Z]+\d?)\b")


def size_of(rows: list[tuple[str, str, float | None, str | None]]) -> str:
    """How much a pack holds, by vote. Each row: chain, description, and the amount and unit of its record."""
    votes: list[tuple[str, str]] = []
    pieces: list[tuple[str, str]] = []
    for retailer, description, amount, unit in rows:
        found = [
            (float("0" + m[1].replace(",", ".") if m[1][0] in ".," else m[1].replace(",", ".")), m[2])
            for m in MEASURE.finditer(bare(description))
        ]
        said = {_measure(*f) for f in found} - {None}
        if amount and unit:
            said |= {_measure(amount, bare(unit))} - {None}
        for kind, number in said:  # type: ignore[misc]
            (pieces if kind == "u" else votes).append((retailer, f"{number:g} {kind}"))
    texts = " ".join(bare(d) for _, d, *_ in rows)
    # A roll of 15 metres is not 15 units, whatever the record says.
    pieces = [(r, p) for r, p in pieces if not re.search(rf"\b{p.split()[0]}\s?(?:MTS?|M)\b", texts)]
    best = _most(votes) or _most(pieces)
    return written(_settled(votes, best, texts)) if best else ""


def _settled(votes: list[tuple[str, str]], best: str, descriptions: str) -> str:
    """The size, or nothing when as many chains say something far from it.

    If one says 473 ml, another 2838 ml and somebody writes "x6", it is a pack, and its size is the whole of it.
    """
    count = Counter(measure for _, measure in votes)
    number, unit = best.split()
    for measure, n in count.items():
        other, its_unit = measure.split()
        if n < count[best] or its_unit != unit or 0.75 < float(other) / float(number) < 1.33:
            continue
        small, large = sorted((float(number), float(other)))
        times = round(large / small)
        said = rf"\b{times}\s?(?:[X*]|U(?:NI?|D)?S?\b)|[X*]\s?{times}\s?(?:U|\b(?![.,\d]))|PCK-{times}-"
        if abs(large / small - times) > 0.01 * times or not re.search(said, descriptions):
            return ""
        best = f"{large:g} {unit}"
    return best


def _measure(amount: float, unit: str) -> tuple[str, float] | None:
    if unit in GRAMS and amount * GRAMS[unit] >= 2:
        return "g", round(amount * GRAMS[unit], 1)
    if unit in LITRES and amount * LITRES[unit] >= 2:
        return "ml", round(amount * LITRES[unit], 1)
    if unit in PIECES and amount >= 2 and amount == int(amount):
        return "u", amount
    return None


def written(measure: str) -> str:
    """1500 ml is 1,5 L, and 40 u is 40 unidades."""
    if not measure:
        return ""
    number, unit = measure.split()
    value = float(number)
    if unit == "u":
        return f"{value:g} unidades"
    if value >= 1000:
        value, unit = value / 1000, {"g": "kg", "ml": "L"}[unit]
    return f"{value:g}".replace(".", ",") + f" {unit}"
