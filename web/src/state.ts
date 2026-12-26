/** Everything the reader can choose, and how it travels in the address of the page. */

import type { Basket } from './basket.ts'
import type { Catalogue, Index } from './data.ts'

export type Lang = 'es' | 'en'
export interface Choice {
  lang: Lang
  region: string
  basket: Basket
  from: number
  month: number
  promo: boolean
  /** The shop of the large receipt, or null for the cheapest. */
  shop: string | null
  /** The town the map looks at, or null for the whole region. */
  town: string | null
}

export const MOST_UNITS = 24
/** The groceries of a month. The small lines of a hanging receipt share one, so more would still fit. */
export const MOST_PRODUCTS = 60

export const opening = (index: Index): Basket =>
  new Map(index.products.flatMap((p, i) => (p.start ? [[i, p.start] as const] : [])))

const same = (a: Basket, b: Basket) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v)

export function read(search: string, index: Index, browser: string): Choice {
  const q = new URLSearchParams(search)
  const last = index.months.length - 1
  const month = (key: string, or: number) => {
    const found = index.months.findIndex((m) => m.month === q.get(key))
    return found < 0 ? or : found
  }
  const from = Math.min(month('from', 0), last - 1)
  const lang = q.get('l')
  return {
    lang: lang === 'es' || lang === 'en' ? lang : browser.toLowerCase().startsWith('es') ? 'es' : 'en',
    region: index.regions.find((r) => r.file === q.get('r'))?.id ?? index.regions[0]!.id,
    basket: readBasket(q.get('b'), index),
    from,
    month: Math.max(from, month('m', last)),
    promo: q.get('p') === '1',
    shop: q.get('s'),
    town: q.get('t'),
  }
}

/** The codes and units of an address. */
function asked(text: string): [code: string, units: number][] {
  return text.split('_').slice(0, MOST_PRODUCTS).flatMap((part) => {
    const [code = '', units = '1'] = part.split('x')
    const count = Math.floor(Number(units))
    return code && count >= 1 ? [[code, Math.min(count, MOST_UNITS)] as [string, number]] : []
  })
}

function readBasket(text: string | null, index: Index): Basket {
  if (text === null) return opening(index)
  const place = new Map(index.products.map((p, i) => [p.code, i]))
  return new Map(
    asked(text).flatMap(([code, units]) => {
      const product = place.get(code)
      return product === undefined ? [] : [[product, units] as const]
    }),
  )
}

/** The codes of an address that this index does not have. */
export function unknown(search: string, index: Catalogue): string[] {
  const place = new Set(index.products.map((p) => p.code))
  return asked(new URLSearchParams(search).get('b') ?? '').flatMap(([code]) => (place.has(code) ? [] : [code]))
}

export function write(choice: Choice, index: Index): string {
  const q = new URLSearchParams({ l: choice.lang })
  const last = index.months.length - 1
  if (choice.region !== index.regions[0]!.id) q.set('r', index.regions.find((r) => r.id === choice.region)!.file)
  if (choice.from) q.set('from', index.months[choice.from]!.month)
  if (choice.month !== last) q.set('m', index.months[choice.month]!.month)
  if (choice.promo) q.set('p', '1')
  if (choice.shop) q.set('s', choice.shop)
  if (choice.town) q.set('t', choice.town)
  if (!same(choice.basket, opening(index))) {
    q.set('b', [...choice.basket].map(([p, n]) => index.products[p]!.code + (n > 1 ? `x${n}` : '')).join('_'))
  }
  return `?${q}`
}
