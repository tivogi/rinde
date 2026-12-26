"""Draws names of the large catalogue at random, to be judged by a person: python checks/draw_names.py seed how_many

The sample that was read is `names_sample.csv`, drawn with `2026 200`. A name is right when somebody at a shelf would know which product
it is, and a type is right when they would look for it there.
"""

import csv
import json
import random
import sys

import duckdb

from ticket import cli

chance, many = random.Random(int(sys.argv[1])), int(sys.argv[2])
goods = json.loads((cli.PAGE / "goods.json").read_text("utf-8"))
everything = [(g, t["es"]) for t in goods["types"] for g in t["goods"]]
drawn = chance.sample(everything, many)
with duckdb.connect(str(cli.DATABASE), read_only=True) as con:
    said = dict(
        con.execute(
            "select code, string_agg(description, ' / ' order by retailer) from int_descriptions "
            "where code in (select unnest(?)) group by code",
            [[g[0] for g, _ in drawn]],
        ).fetchall()
    )
out = csv.writer(sys.stdout, lineterminator="\n")
out.writerow(["code", "name", "size", "type", "chains_write"])
for (code, what, brand, size, *_), type_ in drawn:
    out.writerow([code, f"{what} {goods['brands'][brand]}".strip(), size, type_, said.get(code, "")])
