import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  byChain, cheapestAt, compare, distance, firstPrice, gaps, growth, priceAt, ranked, rate, receipt, reported, since,
} from '../src/basket.ts'
import { type Index, joinBranches, type Region, type Shop } from '../src/data.ts'
import { opening } from '../src/state.ts'

const shop = (name: string, regular: (number | null)[][], promo: Record<string, number>[] = []): Shop => ({
  id: name,
  name,
  branches: 9,
  days: regular.map((r, m) => (r.every((v) => v === null) ? null : `2025-0${m + 1}-15`)),
  regular,
  promo: regular.map((_, m) => promo[m] ?? {}),
})
const region = (...shops: Shop[]): Region => ({ region: 'x', shops })
const basket = new Map([
  [0, 2],
  [1, 1],
  [2, 1],
])

describe('prices', () => {
  const one = shop('one', [[100, 50, 10], [null, 60, 20], [130, 70, null]], [{}, {}, { 0: 90 }])
  it('takes the last price before a gap and says so', () => {
    expect(priceAt(one, 0, 1, 0, false)).toEqual({ value: 100, borrowed: true })
    expect(priceAt(one, 0, 2, 0, false)).toEqual({ value: 130, borrowed: false })
  })
  it('waits two months for a first price, and no more', () => {
    const late = shop('late', [[null, null, 1], [null, null, 1], [40, null, 1], [50, 60, 1]])
    expect(firstPrice(late, 0, 0, false)).toEqual({ value: 40, borrowed: true })
    expect(priceAt(late, 0, 0, 0, false)).toEqual({ value: 40, borrowed: true })
    expect(firstPrice(late, 0, 1, false)).toBeNull()
    expect(priceAt(late, 0, 2, 1, false)).toBeNull()
  })
  it('has no first price in a shop that was not reporting', () => {
    expect(firstPrice(shop('new', [[null], [9]]), 0, 0, false)).toBeNull()
  })
  it('uses the offer only when it is asked for', () => {
    expect(priceAt(one, 0, 2, 0, true)!.value).toBe(90)
    expect(priceAt(one, 0, 2, 1, true)!.value).toBe(70)
  })
})

describe('comparison', () => {
  it('leaves out what one of the shops does not list', () => {
    const c = compare(region(shop('a', [[1, 1, 1], [2, 2, 2]]), shop('b', [[1, 1, 1], [2, 2, null]])), basket, 0, 1, false)
    expect(c).toEqual({ shops: [0, 1], products: [0, 1], out: [], missing: [2], recent: [] })
  })
  it('leaves out a shop that would leave nothing to compare', () => {
    const c = compare(
      region(shop('a', [[1, 1, 1], [2, 2, 2]]), shop('b', [[1, 1, 1], [2, 2, 2]]), shop('c', [[1, null, null], [2, null, null]])),
      basket, 0, 1, false,
    )
    expect(c.shops).toEqual([0, 1])
    expect(c.out).toEqual([2])
  })
  it('accepts a shop that began to report later', () => {
    const c = compare(region(shop('a', [[1, 1, 1], [2, 2, 2]]), shop('new', [[null, null, null], [3, 3, 3]])), basket, 0, 1, false)
    expect(c.shops).toEqual([0, 1])
    expect(receipt(region(shop('new', [[null, null, null], [3, 3, 3]])), 0, c.products, basket, 0, 1, false).before).toBeNull()
  })
  it('adds the same lines on both dates', () => {
    const r = receipt(region(shop('a', [[100, 50, 10], [150, 70, 20]])), 0, [0, 1, 2], basket, 0, 1, false)
    expect([r.before, r.now]).toEqual([260, 390])
  })
  it('tells what was added product by product, and the parts add up', () => {
    const r = receipt(region(shop('a', [[100, 50, 30], [150, 70, 20]])), 0, [0, 1, 2], basket, 0, 1, false)
    expect(growth(r)).toEqual([
      { product: 0, was: 200, added: 100, borrowed: false },
      { product: 1, was: 50, added: 20, borrowed: false },
      { product: 2, was: 20, added: 0, borrowed: false }, // it fell, so nothing was added
    ])
    expect(growth(r).reduce((sum, l) => sum + l.was + l.added, 0)).toBe(r.now)
  })
  it('adds nothing in a shop without a first price', () => {
    const r = receipt(region(shop('new', [[null, null, null], [3, 4, 5]])), 0, [0, 1, 2], basket, 0, 1, false)
    expect(growth(r).map((l) => [l.was, l.added])).toEqual([[6, 0], [4, 0], [5, 0]])
  })
  it('puts the cheapest first and the empty one last', () => {
    const all = region(shop('dear', [[9], [9]]), shop('none', [[null], [null]]), shop('cheap', [[5], [5]]))
    const receipts = [0, 1, 2].map((s) => receipt(all, s, [0], new Map([[0, 1]]), 0, 1, false))
    expect(ranked(receipts).map((r) => r.shop)).toEqual([2, 0, 1])
  })
})

describe('products of the whole catalogue', () => {
  const row = (...regular: number[]) => ({ regular: Uint32Array.from(regular), promo: Uint32Array.from(regular) })
  /** Product 3 came later: two shops list it, one of them from the second month, and the third one never did. */
  const three = region(
    { ...shop('a', [[1, 1, 1], [2, 2, 2], [3, 3, 3]]), more: new Map([[3, row(50, 60, 70)]]) },
    { ...shop('b', [[1, 1, 1], [2, 2, 2], [3, 3, 3]]), more: new Map([[3, row(0, 55, 65)]]) },
    shop('c', [[1, 1, 1], [2, 2, 2], [3, 3, 3]]),
  )
  it('reads them like the first ones, and a zero is no price', () => {
    expect(reported(three.shops[0]!, 2, 3, false)).toBe(70)
    expect(reported(three.shops[1]!, 0, 3, false)).toBeNull()
    expect(reported(three.shops[2]!, 0, 3, false)).toBeNull()
  })
  it('tells what each shop lacks', () => {
    expect(gaps(three, new Map([[0, 1], [3, 1]]), 2)).toEqual([{ shop: 2, products: [3] }])
  })
  it('compares two shops before showing one alone', () => {
    const only = compare(three, new Map([[3, 1]]), 0, 2, false)
    expect(only).toEqual({ shops: [0, 1], products: [3], out: [2], missing: [], recent: [] })
  })
  it('never adds up a product that one of the shown shops does not sell', () => {
    const c = compare(three, new Map([[0, 1], [1, 1], [3, 1]]), 0, 2, false)
    for (const s of c.shops) for (const p of c.products) expect(reported(three.shops[s]!, 2, p, false)).not.toBeNull()
    expect([...c.products, ...c.missing].sort()).toEqual([0, 1, 3])
  })
  it('knows a product that is too new, and from which month it can be compared', () => {
    const late = region(
      { ...shop('a', [[1], [2], [3], [4], [5]]), more: new Map([[3, row(0, 0, 0, 60, 70)]]) },
      { ...shop('b', [[1], [2], [3], [4], [5]]), more: new Map([[3, row(0, 0, 0, 0, 65)]]) },
    )
    const c = compare(late, new Map([[0, 1], [3, 1]]), 0, 4, false)
    expect([c.missing, c.recent]).toEqual([[3], [3]])
    // Its first price may be up to two months late, and that is said next to it.
    expect(since(late, [3], 4, false)).toBe(2)
    expect(since(late, [0], 4, false)).toBe(0)
  })
  it('finds who asks less among those that list it', () => {
    expect(cheapestAt(three, 0, 2, 3, false)).toEqual({ shop: 1, price: { value: 65, borrowed: false } })
    expect(cheapestAt(three, 0, 2, 9, false)).toBeNull()
  })
})

describe('branches', () => {
  const file = {
    shops: ['A'], days: ['2026-12-23'], towns: ['T'], regions: ['R'], misplaced: 0,
    branches: [0, 1, 2].map((i) => [0, 0, 0, -34 - i, -58, ''] as [number, number, number, number, number, string]),
  }
  const table = Uint16Array.from([100, 200, 110, 220, 90, 0, /* promotions */ 0, 0, 55, 0, 0, 0])
  it('compares each branch with the middle price of what it lists', () => {
    const rated = rate(joinBranches(file, table.buffer, 2), new Map([[0, 1], [1, 1]]), false)
    expect(rated[0]!.ratio).toBeCloseTo(300 / 320)
    expect(rated[2]).toBeNull()
  })
  it('knows a real total from an estimate', () => {
    const half = Uint16Array.from([100, 200, 110, 0, 90, 200, 0, 0, 0, 0, 0, 0])
    const rated = rate(joinBranches(file, half.buffer, 2), new Map([[0, 9], [1, 1]]), false)
    expect(rated.map((r) => r!.complete)).toEqual([true, false, true])
    expect(rated[0]!.total).toBeCloseTo(1100)
  })
  it('shows one branch of each chain, real totals before estimates', () => {
    const one = (branch: number, total: number, complete: boolean) => ({ branch, total, complete, ratio: 1, listed: 1 })
    const all = [one(0, 50, false), one(1, 90, true), one(2, 80, true), one(3, 70, true), one(4, 40, false)]
    const chain = (b: number) => ['A', 'A', 'B', 'B', 'C'][b]!
    expect(byChain(all, chain).map((r) => r.branch)).toEqual([3, 1, 4])
    expect(byChain(all, chain, (b) => [1, 2, 3, 4, 5][b]!).map((r) => r.branch)).toEqual([2, 1, 4])
  })
  it('refuses a table of another size', () => {
    expect(() => joinBranches(file, table.buffer, 3)).toThrow()
  })
  it('measures distances', () => {
    expect(distance({ lat: -34.6, lng: -58.38 }, { lat: -31.42, lng: -64.18 })).toBeGreaterThan(630)
    expect(distance({ lat: -34.6, lng: -58.38 }, { lat: -31.42, lng: -64.18 })).toBeLessThan(660)
  })
})

describe('the published files', () => {
  const load = <T,>(name: string) => JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8')) as T
  const index = load<Index>('index')
  it.each(index.regions.map((r) => r.file))('opens %s with at least three shops and eight products', (file) => {
    const data = load<Region>(file)
    const c = compare(data, opening(index), 0, index.months.length - 1, false)
    expect(c.shops.length).toBeGreaterThanOrEqual(3)
    expect(c.products.length).toBeGreaterThanOrEqual(8)
  })
})
