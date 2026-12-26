# The files of prices

`prices/<region>/000.bin` holds what each shop asked for some products, month by month. `branches/000.bin` holds what each branch asks for the same products today. JSON would take four times more room. Each file is compressed with zlib, because hosts do it for text and not for a `.bin`. The browser opens it with `DecompressionStream`.

Once open, each file has the products that follow the first ones of the page, `whole.shard` at a time, in the order of `goods.json`.

1. **Four bytes**, lowest first: the `stamp` of `index.json` and `goods.json`. With another number, the file is from another day, and the page refuses it.
2. **Whole numbers**, seven bits in each byte, lowest first. The eighth bit says that the number goes on.

A **price** is one number, or two:

- `0`: it was not reported.
- `n`: take `n - 1`. Its last bit says whether there is an offer. The rest is the difference with the price before it in the same list, folded so that 0, -1, 1, -2, 2… become 0, 1, 2, 3, 4… With an offer, a second number says how many pesos it takes off.

The first price of a list is the difference with zero. A month without a price does not change what the next one is compared with.

**In `prices/`**, for each product: one number whose bits are the shops that list it, in the order of the region file, and then one price for each month of each of those shops.

**In `branches/`**, for each product: pairs of how many branches in a row ask the same, in the order of `branches.json`, and the price they ask, until every branch is covered.

`warehouse/src/ticket/pack.py` writes them and `web/src/pack.ts` reads them. The tests of both hold the same bytes.
