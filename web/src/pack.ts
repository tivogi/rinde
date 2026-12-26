/** Reads the compact files of prices. Their format is told in `contracts/packed.md`. */

/** What one shop asked for one product, month by month. Zero means that it did not report it. */
export interface Row {
  regular: Uint32Array
  promo: Uint32Array
}

/** The numbers of a file, one after the other: seven bits in each byte, and the eighth says that there is more. */
function reader(bytes: Uint8Array) {
  let at = 0
  let regular = 0
  let promo = 0
  const next = () => {
    let value = 0
    for (let shift = 0; ; shift += 7) {
      const byte = bytes[at++]
      if (byte === undefined) throw new Error('A file of prices ends too soon')
      value |= (byte & 127) << shift
      if (byte < 128) return value
    }
  }
  return {
    next,
    /** The shelf price and the offer that follow, both zero if there is none. */
    price(last: number) {
      const code = next()
      if (!code) {
        regular = promo = 0
        return last
      }
      const step = (code - 1) >> 1
      regular = last + (step & 1 ? -((step + 1) >> 1) : step >> 1)
      promo = (code - 1) & 1 ? regular - next() : regular
      return regular
    },
    regular: () => regular,
    promo: () => promo,
    end() {
      if (at !== bytes.length) throw new Error('A file of prices has more products than the catalogue')
    },
  }
}

/** For each product of the file, the row of each shop that lists it, by its place in the region. */
export function readMonths(bytes: Uint8Array, goods: number, months: number): Map<number, Row>[] {
  const file = reader(bytes)
  const out = Array.from({ length: goods }, () => {
    const mask = file.next()
    const shops = new Map<number, Row>()
    for (let s = 0; mask >> s; s++) {
      if (!((mask >> s) & 1)) continue
      const row = { regular: new Uint32Array(months), promo: new Uint32Array(months) }
      let last = 0
      for (let m = 0; m < months; m++) {
        last = file.price(last)
        row.regular[m] = file.regular()
        row.promo[m] = file.promo()
      }
      shops.set(s, row)
    }
    return shops
  })
  file.end()
  return out
}

/** For each product of the file, what every branch asks. They come in runs of neighbours with the same price. */
export function readBranchPrices(bytes: Uint8Array, goods: number, branches: number): Row[] {
  const file = reader(bytes)
  const out = Array.from({ length: goods }, () => {
    const row = { regular: new Uint32Array(branches), promo: new Uint32Array(branches) }
    let last = 0
    for (let b = 0; b < branches; ) {
      const end = b + file.next()
      last = file.price(last)
      if (end === b || end > branches) throw new Error('A file of prices has other branches')
      row.regular.fill(file.regular(), b, end)
      row.promo.fill(file.promo(), b, end)
      b = end
    }
    return row
  })
  file.end()
  return out
}
