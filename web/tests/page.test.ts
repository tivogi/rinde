import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bars, modules, valid } from '../src/barcode.ts'
import type { Index } from '../src/data.ts'
import { opening, read, write } from '../src/state.ts'

const index = JSON.parse(readFileSync(new URL('../public/data/index.json', import.meta.url), 'utf8')) as Index

describe('barcodes', () => {
  it('draws the example of the standard', () => {
    // 5901234123457, the usual example of EAN-13.
    expect(modules('5901234123457')).toBe(
      '10100010110100111011001100100110111101001110101010110011011011001000010101110010011101000100101',
    )
  })
  it('covers 95 modules', () => expect(modules(index.products[0]!.code)).toHaveLength(95))
  it('starts with a bar', () => expect(bars(index.products[0]!.code)).toMatch(/^M0 0h1v1/))
  it('has a right last digit in every product', () => {
    expect(index.products.filter((p) => !valid(p.code)).map((p) => p.code)).toEqual([])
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
})
