"""The names of the large catalogue, out of what the chains really write."""

import pytest

from ticket import names
from ticket.names import RULES_NOW, Said, expand, named, size_of, written

WRITTEN = [
    ("10", "JABON LIQ CUIDADO RECONF DOVE REP X 220 CC", "DOVE"),
    ("2", "JABON LIQ. MANOS CUIDADO RECONF. DP, DOVE, 220 cm3", "DOVE"),
    ("13", "DOVE JAB LIQ CUID RECONF", "DOVE"),
    ("11", "ALGODON ESTRELLA 100G", "ESTRELLA"),
    ("9", "Algodón ESTRELLA clásico PAQ-100-gr.", "ESTRELLA"),
    ("9", "Té LA VIRGINIA clásico CJA-50-un.", "LA VIRGINIA"),
]
SPELLING = names.Spelling([d for _, d, _ in WRITTEN])


def kind(text: str) -> str | None:
    found = RULES_NOW.kind(expand(text))
    return None if found is None else RULES_NOW.types[found]["es"]


@pytest.mark.parametrize(
    ("text", "clear"),
    [
        ("GALL.C/CHIPS DE CHOC X 120 GRS", "GALLETITAS CON CHIPS DE CHOCOLATE"),
        ("SHAMP P/CABELLO GRASO 400ML", "SHAMPOO PARA CABELLO GRASO"),
        ("Tostad Arroz Dulc S/TACC12x150g PCK-150-gr.", "TOSTADAS ARROZ DULCE SIN TACC"),
        ("MAYONESA LIGHT X350GR DOY-352-gr.", "MAYONESA LIGHT"),
        ("PROTECTOR SOLAR FPS50 X 100 ML", "PROTECTOR SOLAR FPS50"),
        ("CREMA NIVEA 5 EN 1", "CREMA NIVEA 5 EN 1"),
        ("HARINA 0000 PUREZA 1 KG", "HARINA 0000 PUREZA"),
        ("PAPEL HIG. D/H 4X30MT", "PAPEL HIGIENICO DOBLE HOJA"),
        ("PAPEL HIG HS 30MX4 12 M2", "PAPEL HIGIENICO HOJA SIMPLE"),
        ("LECHE LV PARC.DESC. 1% BOT, 1000 cm3", "LECHE LARGA VIDA PARCIALMENTE DESCREMADA 1%"),
    ],
)
def test_shortened_words_become_whole_and_sizes_leave(text, clear):
    assert expand(text) == clear


@pytest.mark.parametrize(
    ("text", "type_"),
    [
        ("SOPAPA TURBO", "Escobas, mopas y secadores"),  # it starts like a soup
        ("SOPAS KNORR", "Caldos y sopas"),
        ("CEPILLO SMILES BATMAN COLGATE X 2", "Cuidado dental"),
        ("CEPILLO PARA PISO", "Escobas, mopas y secadores"),
        ("JABON LIQ. MANOS COCO, SUAVE, 220 cm3", "Jabones de tocador"),
        ("JABON LIQUIDO PARA DILUIR ALA", "Jabón para la ropa"),
        ("DULCE DE LECHE", "Dulce de leche"),
        ("DULCE DE ARANDANO", "Mermeladas, dulces y miel"),
        ("POLVO P/PREP. BIZC. VAINILLA", "Harinas, premezclas y polenta"),
        ("ALFAJOR CHOC X6", "Alfajores"),
        ("OLIVIT XYZ", None),
    ],
)
def test_the_type_is_what_the_thing_is(text, type_):
    assert kind(text) == type_


@pytest.mark.parametrize(
    ("text", "brand", "type_"),
    [
        ("SNACK TASTY BITES CARNE", "PEDIGREE", "Alimento para perros"),
        ("ALIMENTO GATOS PESCADO", "SABROSITOS", "Alimento para gatos"),
        ("PANAL INCONTINENCIA LARGE", "TENA", "Pañales para adultos"),
        ("PANAL XG", "PAMPERS", "Pañales"),
        ("MASCARILLA HIDRATACION", "PANTENE", "Acondicionadores y tratamientos"),
        ("TABLETAS P/MAQ LAVAVAJILLAS", "BRILL", "Detergentes y lavavajillas"),
        ("LECHE UAT 3", "VITAL", "Leches y papillas infantiles"),
        ("DISCOS DE ARROZ DULCES", "GRANDIET", "Panes, tostadas y tortillas"),
        ("SNACK CARNE", "PEHUAMAR", "Papas fritas, palitos y snacks"),
        ("JABON LIQUIDO FLORAL", "ALGABO", "Jabones de tocador"),
        ("JABON LIQUIDO FLORAL", "ZORRO", "Jabón para la ropa"),
        ("JAB LIQ ROPA BE CUID", "SKIP", "Jabón para la ropa"),
        ("SERUM FACIAL", "GARNIER", "Cremas y cuidado de la piel"),
        ("OLIVIT XYZ", "PEDIGREE", None),  # the brand alone does not say what it is
    ],
)
def test_the_brand_helps_only_where_a_rule_asks_for_it(text, brand, type_):
    found = RULES_NOW.kind(expand(text), brand)
    assert (None if found is None else RULES_NOW.types[found]["es"]) == type_


def test_brands_are_written_as_their_owners_do_and_pure_is_not_puree():
    assert SPELLING.name("HELLMANNS") == "Hellmann’s"
    assert SPELLING.sentence("TE GREEN PURE") == "Té green pure"
    assert SPELLING.sentence("PURE DE TOMATE") == "Puré de tomate"


def test_a_store_does_not_brand_what_others_sell():
    said = [Said("10", "PAN CHIP", "CARREFOUR CRISTAL"), Said("9", "pan chips LA PANERITA", "LA PANERITA")]
    assert named(said, SPELLING).brand == "La Panerita"
    assert names.brand_of([Said("10", "AZUCAR CHANGO", "CHANGO")]) == "CHANGO"


def test_the_name_says_what_the_thing_is():
    said = [Said("10", "PPATROL SKYE 3 EN 1", "ALGABO"), Said("13", "SHAMPOO PAW PATROL", "ALGABO")]
    assert named(said, SPELLING).what.startswith("Shampoo")


def test_the_title_of_a_book_stays_whole():
    said = [
        Said("10", "LB LA RIQUEZA QUE EL DINERO NO PUEDE COMPRAR NE", "PRH"),
        Said("11", "RIQUEZA DINERO PUEDE", "PRH"),
    ]
    assert named(said, SPELLING).what == "Libro la riqueza que el dinero no puede comprar"


def test_a_brand_stuck_to_a_word_leaves_too():
    assert names.without("SHAMPOO RESTAURACIONPLUSBELLE", "PLUSBELLE") == "SHAMPOO RESTAURACION"
    assert names.without("SHAMPOO JOHNSONS BABY", "JOHNSON BABY") == "SHAMPOO"


def test_the_flour_says_how_fine_it_is():
    said = [
        Said("10", "HARINA PUREZA ULTRA REFINADA", "PUREZA"),
        Said("2", "HARINA DE TRIGO 0000, PUREZA", "PUREZA"),
    ]
    assert named(said, SPELLING).what == "Harina de trigo 0000"


def test_two_chains_that_disagree_on_the_size_leave_it_blank():
    assert size_of([("10", "MILA X 110 GRS", None, None), ("12", "MILA 220 GRM", None, None)]) == ""
    assert size_of([("10", "PAN 380 GRS", None, None), ("9", "PAN 360 GRS", None, None)]) == "380 g"
    pack = [("2", "CERVEZA LATA X6U", 2838.0, "cm3"), ("9", "cerveza 473cc PCK-6-un.", None, None)]
    assert size_of(pack) == "2,838 L"
    assert size_of([("9", "FILM ADHERENTE MAPA 15MT", 15.0, "un")]) == ""


def test_the_name_is_whole_and_leaves_the_brand_and_the_size_apart():
    said = [Said(*w) for w in WRITTEN[:3]]
    found = named(said, SPELLING)
    assert (found.what, found.brand) == ("Jabón líquido manos cuidado reconfortante", "Dove")


def test_accents_come_from_the_table_and_from_who_writes_them():
    assert named([Said("11", "ALGODON ESTRELLA 100G", "ESTRELLA")], SPELLING).what == "Algodón"
    assert named([Said("10", "PAN DE LECHE", "")], SPELLING).what == "Pan de leche"
    assert named([Said("10", "CREMA PROTECCION TOTAL", "")], SPELLING).what == "Crema protección total"
    assert named([Said("10", "TE CLASICO", "LA VIRGINIA")], SPELLING).what == "Té clásico"


def test_a_brand_called_nothing_is_no_brand():
    assert names.brand_of([Said("10", "PALA", "SIN MARCA"), Said("11", "PALA", "S/D")]) == ""
    assert names.brand_of([Said("10", "LB CUENTOS", "PRH")]) == "PENGUIN RANDOM HOUSE"


@pytest.mark.parametrize(
    ("rows", "size"),
    [
        ([("10", "ACEITE X 900 CC", 900.0, "ml"), ("2", "ACEITE", 0.9, "lt")], "900 ml"),
        ([("10", "GASEOSA X 2.25 LT", None, None)], "2,25 L"),
        ([("9", "Azúcar PAQ-1-Kg", 1.0, "kg")], "1 kg"),
        ([("10", "TE X 50 SAQUITOS", 1.0, "un")], "50 unidades"),
        ([("10", "SARTEN", 1.0, "un")], ""),  # one pan is not a size
    ],
)
def test_the_size_is_what_most_chains_say(rows, size):
    assert size_of(rows) == size


def test_a_size_is_written_as_people_read_it():
    assert [written(w) for w in ("1500 ml", "250 g", "12 u")] == ["1,5 L", "250 g", "12 unidades"]
