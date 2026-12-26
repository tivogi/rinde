import { describe, expect, it } from 'vitest'
import { type Catalogue, type GoodsFile, joinGoods, till } from '../src/data.ts'
import { distance, finder, words } from '../src/search.ts'

const index = {
  products: [{ code: '7790895000997', es: 'Coca-Cola', en: 'Coca-Cola', size: '2,25 L', aisle: 'drinks', line: 'COCA-COLA', start: 1 }],
  first: 1,
  types: [],
  whole: { stamp: 7 },
} as unknown as Catalogue
const file: GoodsFile = {
  stamp: 7,
  brands: ['Cañuelas', 'La Virginia', 'Dove', 'Pedigree', 'Ñandú'],
  first: [[0, 1, 9]],
  types: [
    { aisle: 'drinks', es: 'Gaseosas', en: 'Soft drinks', goods: [] },
    { aisle: 'pantry', es: 'Aceites', en: 'Oil', goods: [['1', 'Aceite de girasol', 0, '1,5 L', 1, 8], ['2', 'Aceite de girasol', 0, '900 ml', 1, 3]] },
    { aisle: 'pantry', es: 'Café', en: 'Coffee', goods: [['3', 'Café molido', 1, '500 g', 1, 7]] },
    { aisle: 'care', es: 'Shampoo', en: 'Shampoo', goods: [['4', 'Shampoo reconstrucción', 2, '400 ml', 1, 5]] },
    { aisle: 'pets', es: 'Alimento para perros', en: 'Dog food', goods: [['5', 'Alimento para cachorros', 3, '3 kg', 1, 4]] },
    { aisle: 'pantry', es: 'Yerba mate', en: 'Yerba mate', goods: [['6', 'Yerba mate', 4, '1 kg', 1, 4]] },
  ],
}
const whole = joinGoods(index, file)
const look = finder(whole)
const found = (text: string) => look(text).found.map((p) => whole.products[p]!.code)

describe('search', () => {
  it('ignores accents, capitals and the order of the words', () => {
    expect(found('CAFE virginia')).toEqual(['3'])
    expect(found('canuelas aceite')).toEqual(['1', '2'])
    expect(found('ñandu')).toEqual(['6'])
  })
  it('finds by the beginning of a word, while it is being typed', () => {
    expect(found('sham')).toEqual(['4'])
    expect(found('gira 1.5')).toEqual(['1'])
  })
  it('knows the ways to write a size', () => {
    expect(words('900 cc')).toEqual(words('900ml'))
    expect(words('x 3\ng')).toEqual(['x', '3'])
    expect(found('aceite 1,5 lts')).toEqual(['1'])
    expect(found('cafe 500 grs')).toEqual(['3'])
  })
  it('forgives a wrong letter, and says that it guessed', () => {
    expect(look('shanpoo')).toEqual({ found: [4], guessed: true })
    expect(look('shampoo').guessed).toBe(false)
    expect(found('girasil')).toEqual(['1', '2'])
    expect(found('pedigre')).toEqual(['5'])
  })
  it('knows two words written as one, and does not call it a guess', () => {
    expect(look('cocacola')).toEqual({ found: [0], guessed: false })
    expect(found('aceitegirasol')).toEqual(['1', '2'])
  })
  it('finds by what the thing is, in both languages', () => {
    expect(found('dog food')).toEqual(['5'])
    expect(found('gaseosa')).toEqual(['7790895000997'])
  })
  it('finds a barcode', () => expect(found('7790895000997')).toEqual(['7790895000997']))
  it('finds nothing for nothing', () => {
    expect(found('')).toEqual([])
    expect(found('xylophone')).toEqual([])
    expect(found('de la')).toEqual([])
  })
  it('puts first what more supermarkets sell', () => expect(found('aceite')[0]).toBe('1'))
})

describe('letters between two words', () => {
  it('counts a swap as one', () => expect(distance('yerba', 'yebra', 2)).toBe(1))
  it('gives up beyond the limit', () => expect(distance('arroz', 'fideos', 2)).toBe(3))
})

describe('the whole catalogue', () => {
  it('keeps the places of the first products and says where each one is sold', () => {
    expect(whole.products[0]).toMatchObject({ code: '7790895000997', type: 0, regions: 1, shops: 9 })
    expect(whole.products).toHaveLength(7)
  })
  it('refuses a file from another day', () => expect(() => joinGoods(index, { ...file, stamp: 8 })).toThrow())
  it('writes a short line, as a till would', () => {
    expect(till('Aceite de girasol', 'Cañuelas')).toBe('ACEIT CAÑUELAS')
    expect(till('Banana', '')).toBe('BANANA')
    expect(till('Shampoo', 'La Serenísima Clásica').length).toBeLessThanOrEqual(14)
  })
})
