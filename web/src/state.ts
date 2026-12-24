/** Everything the reader can choose, and how it travels in the address of the page. */

import type { Basket } from './basket.ts'
import type { Index } from './data.ts'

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
/** With one peso line per product, more than this does not fit in a hanging receipt. */
export const MOST_PRODUCTS = 30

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

function readBasket(text: string | null, index: Index): Basket {
  if (text === null) return opening(index)
  const place = new Map(index.products.map((p, i) => [p.code, i]))
  const basket = new Map<number, number>()
  for (const part of text.split('_').slice(0, MOST_PRODUCTS)) {
    const [code = '', units = '1'] = part.split('x')
    const product = place.get(code)
    const count = Math.floor(Number(units))
    if (product !== undefined && count >= 1) basket.set(product, Math.min(count, MOST_UNITS))
  }
  return basket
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
