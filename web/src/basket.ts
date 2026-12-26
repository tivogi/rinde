/** What a basket costs in each shop, and which comparisons are fair. No screen and no network here. */

import type { Branches, Region, Shop } from './data.ts'

/** Units of each product, by its position in the catalogue. */
export type Basket = ReadonlyMap<number, number>

export interface Price {
  value: number
  /** The shop did not list it that month: the price is from another month, and the page says so. */
  borrowed: boolean
}

/** What the shop reported that exact month. */
export function reported(shop: Shop, month: number, product: number, promo: boolean): number | null {
  const later = shop.more?.get(product)
  if (later) return (promo ? later.promo[month] : later.regular[month]) || null
  const regular = shop.regular[month]?.[product] ?? null
  return regular === null || !promo ? regular : (shop.promo[month]?.[product] ?? regular)
}

/** Months after the first one in which a product may still get its first price. */
export const PATIENCE = 2

/** What the shop asked at the beginning: that month or, if it is missing, one of the next two. */
export function firstPrice(shop: Shop, from: number, product: number, promo: boolean): Price | null {
  if (shop.days[from] === null || shop.days[from] === undefined) return null
  for (let m = from; m <= from + PATIENCE; m++) {
    const value = reported(shop, m, product, promo)
    if (value !== null) return { value, borrowed: m !== from }
  }
  return null
}

/** The price of the month or, if it is missing, the last one known by then. */
export function priceAt(shop: Shop, from: number, month: number, product: number, promo: boolean): Price | null {
  for (let m = month; m >= from; m--) {
    const value = reported(shop, m, product, promo)
    if (value !== null) return { value, borrowed: m !== month }
  }
  const first = month - from < PATIENCE ? firstPrice(shop, from, product, promo) : null
  return first && { ...first, borrowed: true }
}

export interface Comparison {
  /** Shops and products with every price: any shop can be compared with any other. */
  shops: number[]
  products: number[]
  /** Shops of the region that stay out because they do not list enough of the basket. */
  out: number[]
  /** Products of the basket that stay out because one of the compared shops does not list them. */
  missing: number[]
  /** Those of `missing` that two shops or more list today, but that had no price yet on the first month. */
  recent: number[]
}

const bits = (n: number) => {
  let count = 0
  for (let v = n; v; v &= v - 1) count++
  return count
}

/** The shops that can compare a product, as bits: it has a price today and, if they reported then, a first one. */
function listers(region: Region, product: number, from: number, last: number, promo: boolean): number {
  return region.shops.reduce((mask, shop, s) => {
    const old = shop.days[from] !== null && from !== last
    const is = reported(shop, last, product, promo) !== null && (!old || firstPrice(shop, from, product, promo) !== null)
    return is ? mask | (1 << s) : mask
  }, 0)
}

/**
 * The largest complete table of shops by products, trying every group of shops.
 *
 * With one shop there is nothing to compare, so a group of two wins over any single one.
 */
export function compare(region: Region, basket: Basket, from: number, last: number, promo: boolean): Comparison {
  const wanted = [...basket.keys()]
  const lists = wanted.map((p) => listers(region, p, from, last, promo))
  let best = { group: 0, products: 0, score: 0 }
  for (let group = 1; group < 1 << region.shops.length; group++) {
    const products = lists.filter((mask) => (mask & group) === group).length
    const shops = bits(group)
    const score = shops > 1 ? products * shops * 100 : products
    if (score > best.score || (score === best.score && products > best.products)) best = { group, products, score }
  }
  const { group } = best
  const missing = wanted.filter((_, i) => !group || (lists[i]! & group) !== group)
  return {
    shops: region.shops.map((_, s) => s).filter((s) => group & (1 << s)),
    products: wanted.filter((p) => !missing.includes(p)),
    out: region.shops.map((_, s) => s).filter((s) => !(group & (1 << s))),
    missing,
    recent: missing.filter(
      (p) => bits(listers(region, p, from, last, promo)) < 2 && bits(listers(region, p, last, last, promo)) > 1,
    ),
  }
}

/** The first month from which two shops or more can compare all these products, or null if there is none. */
export function since(region: Region, products: readonly number[], last: number, promo: boolean): number | null {
  for (let m = 0; m < last; m++) {
    const able = (p: number) =>
      region.shops.filter((s) => reported(s, last, p, promo) !== null && firstPrice(s, m, p, promo) !== null).length > 1
    if (products.every(able)) return m
  }
  return null
}

/** The shop of the region that asks less for one product that month, among those that list it. */
export function cheapestAt(region: Region, from: number, month: number, product: number, promo: boolean) {
  let best: { shop: number; price: Price } | null = null
  for (const [s, shop] of region.shops.entries()) {
    const price = priceAt(shop, from, month, product, promo)
    if (price && !price.borrowed && (!best || price.value < best.price.value)) best = { shop: s, price }
  }
  return best
}

/** What each shop of the region does not report on the last month, out of a basket. */
export const gaps = (region: Region, basket: Basket, last: number): { shop: number; products: number[] }[] =>
  region.shops
    .map((shop, s) => ({ shop: s, products: [...basket.keys()].filter((p) => reported(shop, last, p, false) === null) }))
    .filter((g) => g.products.length)

export interface Line {
  product: number
  units: number
  now: Price | null
  before: Price | null
}
export interface Receipt {
  shop: number
  lines: Line[]
  /** Pesos of the lines with a price on the chosen month. */
  now: number
  /** The same lines on the first month, or null if the shop was not reporting yet. */
  before: number | null
}

/** The receipt of some products in one shop. The totals cover the same lines on both dates. */
export function receipt(
  region: Region,
  shop: number,
  products: readonly number[],
  basket: Basket,
  from: number,
  month: number,
  promo: boolean,
): Receipt {
  const data = region.shops[shop]!
  const lines = products.map((product): Line => {
    const units = basket.get(product) ?? 1
    return {
      product,
      units,
      now: priceAt(data, from, month, product, promo),
      before: firstPrice(data, from, product, promo),
    }
  })
  const paid = lines.filter((l) => l.now)
  const both = paid.length > 0 && paid.every((l) => l.before !== null)
  return {
    shop,
    lines,
    now: paid.reduce((sum, l) => sum + l.units * l.now!.value, 0),
    before: both ? paid.reduce((sum, l) => sum + l.units * l.before!.value, 0) : null,
  }
}

/** What one line put into the receipt: the money it cost at the start, and the money added since. */
export interface Growth {
  product: number
  was: number
  added: number
  /** The first price is from a later month. */
  borrowed: boolean
}

/**
 * Splits every line in two, so what was added can be told product by product.
 * Without a first price for every line there is nothing to split: the whole receipt counts as `was`.
 */
export function growth(r: Receipt): Growth[] {
  return r.lines.map(({ product, units, now, before }) => {
    const paid = now ? units * now.value : 0
    if (r.before === null || !before) return { product, was: paid, added: 0, borrowed: now?.borrowed ?? false }
    const was = Math.min(paid, units * before.value)
    return { product, was, added: paid - was, borrowed: before.borrowed }
  })
}

/** Cheapest first. Shops without any price go last. */
export const ranked = (receipts: Receipt[]) =>
  [...receipts].sort((a, b) => (a.now || Infinity) - (b.now || Infinity) || a.shop - b.shop)

/** A branch is compared if it lists at least this share of the basket, in pesos. */
export const ENOUGH = 0.6

export interface Rated {
  branch: number
  /** What it asks for the basket, over what the middle branch of the country asks for the same products. */
  ratio: number
  /** The basket at this branch. Products it does not list count at the middle price times `ratio`. */
  total: number
  listed: number
  /** It lists the whole basket, so `total` is a sum of real prices and not an estimate. */
  complete: boolean
}

/** Rates every branch for a basket. */
export function rate(branches: Branches, basket: Basket, promo: boolean): (Rated | null)[] {
  const { all, prices, products, more } = branches
  const read = (b: number, p: number) => {
    if (p >= products) return more?.get(p)?.[promo ? 'promo' : 'regular'][b] ?? 0
    const regular = prices.regular[b * products + p]!
    return promo ? prices.promo[b * products + p]! || regular : regular
  }
  const wanted = [...basket].map(([product, units]) => {
    const seen = all
      .map((_, b) => read(b, product))
      .filter((v) => v > 0)
      .sort((a, b) => a - b)
    return { product, units, middle: seen[seen.length >> 1] ?? 0 }
  })
  const whole = wanted.reduce((sum, w) => sum + w.units * w.middle, 0)
  return all.map((_, branch) => {
    let paid = 0
    let usual = 0
    let listed = 0
    for (const { product, units, middle } of wanted) {
      const value = read(branch, product)
      if (!value) continue
      paid += units * value
      usual += units * middle
      listed++
    }
    if (!whole || usual < whole * ENOUGH) return null
    const ratio = paid / usual
    return { branch, ratio, total: ratio * whole, listed, complete: listed === wanted.length }
  })
}

/** One branch for each chain, in the order a shopper wants them: real totals first, then estimates. */
export function byChain(rated: Rated[], chain: (branch: number) => string, away?: (branch: number) => number): Rated[] {
  const best = new Map<string, Rated>()
  for (const r of rated) {
    const name = chain(r.branch)
    const other = best.get(name)
    if (!other || better(r, other, away)) best.set(name, r)
  }
  return [...best.values()].sort((a, b) => Number(b.complete) - Number(a.complete) || a.total - b.total)
}

/** Between two branches of a chain: a whole basket before an estimate, then the nearest, or the cheapest. */
function better(a: Rated, b: Rated, away?: (branch: number) => number): boolean {
  if (a.complete !== b.complete) return a.complete
  if (away) return away(a.branch) < away(b.branch)
  return a.total < b.total
}

/** The value that leaves a share `k` of a sorted list below it. */
export const quantile = (sorted: readonly number[], k: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * k))] ?? 0

const RADIUS = 6371
/** Kilometres between two points. */
export function distance(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad)
  return RADIUS * Math.hypot(x, (b.lat - a.lat) * rad)
}
