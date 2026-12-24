from ticket.places import spelled, street, town


def test_one_town_for_all_its_spellings():
    assert town("CAPITAL FEDERAL", "Salguero") == "Ciudad de Buenos Aires"
    assert town("SAN MIGUEL DE TUCUMAN", None) == "San Miguel de Tucuman"
    assert spelled(["San Miguel de Tucuman", "San Miguel de Tucumán"])["San Miguel de Tucuman"].endswith(
        "mán"
    )


def test_the_town_is_in_the_branch_when_the_shop_wrote_the_province():
    assert town("BUENOS AIRES", "30 - HAEDO") == "Haedo"
    assert town("CAPITAL FEDERAL", "252 - PALERMO") == "Palermo"
    assert town("BUENOS AIRES", "Laprida") == "Buenos Aires"


def test_streets_lose_what_is_not_an_address():
    assert street("CL RAWSON 3773") == "Rawson 3773"
    assert street("AV EVA PERON 5462 (VILLA LUGANO) ") == "Av. Eva Peron 5462"
    assert street("Av. 19 de Abril 779 0") == "Av. 19 de Abril 779"
    assert street("Cacheuta 4419 4419") == "Cacheuta 4419"
    assert street(None) == ""
