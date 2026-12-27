# What is not mine

The code, the texts and the design of this repository are under the [LICENSE](LICENSE). This page lists what comes from others, each with its own licence.

| What | From | Licence |
|---|---|---|
| Prices and branches | [SEPA, Precios Claros](https://datos.produccion.gob.ar/dataset/sepa-precios), Government of Argentina | CC BY 4.0 |
| Days before December 2026 | The [public copies](https://github.com/catdevnull/sepa-precios-metadata) that catdevnull keeps of those files | The same as the source |
| Official averages | [INDEC](https://www.indec.gob.ar/), used to compare | Public statistics |
| Towns | [Georef](https://www.argentina.gob.ar/georef), Government of Argentina | CC BY 4.0 |
| Outline of the map | [Natural Earth](https://www.naturalearthdata.com/) | Public domain |
| Type | Archivo, by Omnibus-Type | OFL 1.1 |
| Page | React | MIT |
| First sketch, in `design/vendor` | [anime.js](https://github.com/juliangarnier/anime) | MIT |
| Guidance for agents, in `.claude/skills` | [ECC](https://github.com/affaan-m/ECC), by Affaan Mustafa | MIT, in `.claude/ECC-LICENSE` |

**The prices are not mine, and the licence of this repository does not cover them.** `web/public/data` and `warehouse/seeds` derive from SEPA and may be used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with credit to the source. They were changed: products were joined by bar code, their names rewritten and their prices averaged by month and supermarket. The government does not sponsor or endorse this project. The names of brands and supermarkets belong to their owners and only say what each price is of.

Building the page writes `licenses.txt` next to it, with the full licence of each library and typeface that it carries. The libraries of Python are not included: `uv` downloads them, each with its licence.
