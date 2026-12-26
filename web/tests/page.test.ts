import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bars, modules, valid } from '../src/barcode.ts'
import { type Catalogue, type GoodsFile, type Index, joinGoods } from '../src/data.ts'
import { opening, read, unknown, write } from '../src/state.ts'

const load = <T,>(name: string) => JSON.parse(readFileSync(new URL(`../public/data/${name}`, import.meta.url), 'utf8')) as T
const data = load<Index>('index.json')
const index: Catalogue = { ...data, first: data.products.length, types: [] }
const whole = joinGoods(index, load<GoodsFile>('goods.json'))

describe('barcodes', () => {
  it('draws the example of the standard', () => {
    // 5901234123457, the usual example of EAN-13.
    expect(modules('5901234123457')).toBe(
      '10100010110100111011001100100110111101001110101010110011011011001000010101110010011101000100101',
    )
  })
  it('covers 95 modules', () => expect(modules(index.products[0]!.code)).toHaveLength(95))
  it('starts with a bar', () => expect(bars(index.products[0]!.code).path).toMatch(/^M0 0h1v1/))
  it('draws the short codes of small packs, and those of the United States', () => {
    // 96385074, the usual example of EAN-8.
    expect(modules('96385074')).toBe('1010001011010111101111010110111010101001110111001010001001011100101')
    expect(modules('036000291452')).toBe(modules('0036000291452'))
    expect(['96385074', '036000291452', '5901234123457'].every(valid)).toBe(true)
    expect(['96385075', '036000291453', '5901234123456', '15901234123454'].some(valid)).toBe(false)
  })
  it('has a right last digit in every product', () => {
    expect(whole.products.filter((p) => !valid(p.code)).map((p) => p.code)).toEqual([])
  })
})

describe('address', () => {
  it('opens with the usual basket and the last month', () => {
    const c = read('', index, 'es-AR')
    expect(c.lang).toBe('es')
    expect(c.basket).toEqual(opening(index))
    expect(c.month).toBe(index.months.length - 1)
    expect(write(c, index)).toBe('?l=es')
  })
  it('comes back the same', () => {
    const c = { ...read('', index, 'en'), basket: new Map([[3, 2], [50, 1]]), month: 4, from: 2, promo: true, region: 'Cuyo', shop: '9-1', town: 'Morón' }
    expect(read(write(c, index), index, 'es')).toEqual(c)
  })
  it('keeps an empty basket empty', () => {
    const c = { ...read('', index, 'en'), basket: new Map() }
    expect(read(write(c, index), index, 'en').basket.size).toBe(0)
  })
  it('ignores what it does not understand', () => {
    const c = read('?r=mars&m=1999-01&from=2030-01&b=123_777x-4_xx&l=fr&s=%3Cb%3E', index, 'es')
    expect(c.region).toBe('GBA')
    expect(c.basket.size).toBe(0)
    expect(c.lang).toBe('es')
  })
  it('keeps the addresses from when the catalogue had 118 products', () => {
    const old = '?l=es&r=cuyo&p=1&b=7793704000928_7790895000997x2_7791293043791'
    expect(unknown(old, index)).toEqual([])
    const [small, large] = [read(old, index, 'es'), read(old, whole, 'es')]
    expect(large).toEqual(small)
    expect([...small.basket.values()]).toEqual([1, 2, 1])
    expect(write(large, whole)).toBe(old)
  })
  it('carries any product of the whole catalogue, and knows when it has to fetch it', () => {
    const last = whole.products.length - 1
    const c = { ...read('', whole, 'es'), basket: new Map([[0, 1], [last, 3]]) }
    const address = write(c, whole)
    expect(unknown(address, index)).toEqual([whole.products[last]!.code])
    expect(unknown(address, whole)).toEqual([])
    expect(read(address, whole, 'es').basket).toEqual(c.basket)
  })
})
