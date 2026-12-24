"""Names of towns and streets, which every shop writes in its own way."""

import re
import unicodedata

SMALL = {"de", "del", "la", "las", "los", "el", "y", "e"}
SHORT = {
    "gral": "General",
    "gral.": "General",
    "vte": "Vicente",
    "fdo": "Fernando",
    "cdad.": "Ciudad",
    "cuidad": "Ciudad",
    "pto": "Puerto",
    "sta": "Santa",
    "sta.": "Santa",
    "cnel": "Coronel",
    "gdor": "Gobernador",
}
CAPITAL = "Ciudad de Buenos Aires"
SAME = {
    "caba": CAPITAL,
    "c.a.b.a.": CAPITAL,
    "capital federal": CAPITAL,
    "cdad. de bs.as": CAPITAL,
    "ciudad autonoma buenos aires": CAPITAL,
    "ciudad autonoma de buenos aires": CAPITAL,
    "jose c paz": "José C. Paz",
    "jose clemente paz": "José C. Paz",
    "marcos juares": "Marcos Juárez",
    "mendoza ciudad": "Mendoza",
    "ciudad de cordoba": "Córdoba",
    "ciudad de cordoba norte": "Córdoba",
    "ciudad de salta": "Salta",
    "ciudad de san juan": "San Juan",
    "ciudad de santa fe": "Santa Fe",
    "cuidad de santa fe": "Santa Fe",
    "ciudad de tucuman": "San Miguel de Tucumán",
    "san fdo del valle de catamarca": "San Fernando del Valle de Catamarca",
    "v illa lugano": "Villa Lugano",
    "villa bosh": "Villa Bosch",
    "villanueva": "Villa Nueva",
    "laferrere": "Gregorio de Laferrere",
    "bariloche": "San Carlos de Bariloche",
    "palomar": "El Palomar",
    "derqui": "Presidente Derqui",
    "maschwitz": "Ingeniero Maschwitz",
    "escobar": "Belén de Escobar",
    "ituizango": "Ituzaingó",
    "adolfo sordeaux": "Adolfo Sourdeaux",
    "maq francisco savio": "Maquinista Savio",
    "concepc del uruguay": "Concepción del Uruguay",
    "parana-entre rios": "Paraná",
    "devoto": "Villa Devoto",
    "lugano": "Villa Lugano",
    "paternal": "La Paternal",
    "pompeya": "Nueva Pompeya",
    "san nicolas": "San Nicolás de los Arroyos",
    "san ramon de la nueva oran": "Orán",
    "san jose de guaymallen": "Guaymallén",
    "villa nueva de guaymallen": "Guaymallén",
    "williams c morris": "William C. Morris",
    "williams morris": "William C. Morris",
    "tablada": "La Tablada",
    "villa tesei": "Villa Santos Tesei",
    "general fernandez oro": "General Fernández Oro",
    "fernandez oro": "General Fernández Oro",
    "piedra buena": "Comandante Luis Piedra Buena",
    "san julian": "Puerto San Julián",
    "el jaguel": "El Jagüel",
}
# One shop writes its province, or the whole city, where the town goes.
NOT_A_TOWN = {"buenos aires", "entre rios", "la pampa", "capital federal", "jujuy", "corrientes", "chaco"}


def key(name: str) -> str:
    """The name without accents or capitals."""
    letters = unicodedata.normalize("NFD", name)
    return " ".join("".join(c for c in letters if unicodedata.category(c) != "Mn").lower().split())


def capitals(name: str) -> str:
    words = [SHORT.get(w.lower(), w) for w in name.split()]
    out = [
        w.lower() if i and w.lower() in SMALL else (w if w[1:].islower() and w[:1].isupper() else _capital(w))
        for i, w in enumerate(words)
    ]
    return " ".join(out)


def _capital(word: str) -> str:
    """'H.YRIGOYEN' becomes 'H.Yrigoyen'."""
    return re.sub(r"[^\W\d_]+", lambda m: m.group().capitalize(), word)


def town(name: str | None, branch: str | None) -> str:
    """The town of a branch. If the shop wrote a province, the town is in the name of the branch."""
    text = re.sub(r"[*]|\s+$", "", name or "").strip()
    inside = re.match(r"^\d+\s*-\s*(\D+)$", (branch or "").strip())
    if inside and key(text) in NOT_A_TOWN:
        text = re.sub(r"\(.*?\)|\s[IVX]+$", "", inside.group(1)).strip()
    text = re.sub(r"\s(Dpto|Pdo|Part)\b.*$", "", text, flags=re.IGNORECASE)
    if "�" in text or "ï¿½" in text.lower():
        text = re.sub("�|ï¿½", "ñ", text, flags=re.IGNORECASE)
    return SAME.get(key(text)) or capitals(text)


def spelled(names: list[str], official: dict[str, str] | None = None) -> dict[str, str]:
    """One spelling for each town: the official one, or else the one with most accents."""
    best: dict[str, str] = dict(official or {})
    known = set(best)
    for name in sorted(names):
        if key(name) in known:
            continue
        accents = sum(ord(c) > 127 for c in name)
        if key(name) not in best or accents > sum(ord(c) > 127 for c in best[key(name)]):
            best[key(name)] = name
    return {name: best[key(name)] for name in names}


def street(text: str | None) -> str:
    """'CL RAWSON 3773' and 'Av. 19 de Abril 779 0' become 'Rawson 3773' and 'Av. 19 de Abril 779'."""
    line = re.sub(r"\(.*?\)|\(.*$", "", text or "")
    line = re.sub(r"^\s*CL\s+", "", line)
    line = re.sub(r"^\s*(AV|AVENIDA|Av|Avenida)\.?\s+", "Av. ", line)
    line = re.sub(r"(\s+0+|\s+S/?N)+\s*$", "", " ".join(line.split()))
    line = re.sub(r"\b(\d+) \1$", r"\1", line)
    return capitals(line).strip(" ,.-")
