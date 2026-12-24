import { useDeferredValue, useEffect, useState } from 'react'
import { bars } from './barcode.ts'
import { type Basket, priceAt } from './basket.ts'
import type { Aisle, Index, Shop } from './data.ts'
import { type Lang, MOST_PRODUCTS, MOST_UNITS } from './state.ts'
import { content } from './unit.ts'
import type { Words, Writer } from './words.ts'

const AISLES: Aisle[] = ['pantry', 'fresh', 'sweets', 'drinks', 'cleaning', 'care']
/** Products shown before asking for the rest: four rows on a phone, three on a wide screen. */
const FEW = () => (matchMedia('(max-width: 47.5rem)').matches ? 8 : 18)
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

interface Props {
  index: Index
  shop: Shop
  basket: Basket
  from: number
  month: number
  promo: boolean
  lang: Lang
  t: Words
  w: Writer
  onChange: (basket: Basket) => void
}

export function Shelf({ index, shop, basket, from, month, promo, lang, t, w, onChange }: Props) {
  const [aisle, setAisle] = useState<Aisle | 'yours'>('pantry')
  const [text, setText] = useState('')
  const [whole, setWhole] = useState(false)
  const wanted = plain(useDeferredValue(text).trim())
  const all = index.products.map((_, i) => i)
  useEffect(() => setWhole(false), [aisle, wanted])
  const found = wanted
    ? all.filter((i) => {
        const p = index.products[i]!
        const label = plain(`${p.es} ${p.en} ${p.size}`)
        return wanted.split(/\s+/).every((word) => label.includes(word))
      })
    : aisle === 'yours'
      ? [...basket.keys()].sort((a, b) => a - b)
      : all.filter((i) => index.products[i]!.aisle === aisle)

  const few = FEW()
  /** Hiding two or three would cost a tap and save nothing. */
  const shown = whole || found.length <= few + 3 ? found : found.slice(0, few)

  const put = (product: number, units: number) => {
    const next = new Map(basket)
    if (units > 0) next.set(product, Math.min(units, MOST_UNITS))
    else next.delete(product)
    onChange(next)
  }
  const isFull = basket.size >= MOST_PRODUCTS

  return (
    <div className="shelves">
      <h2 id="build">{t.build}</h2>
      <p className="help">{t.buildHelp}</p>
      <div className="find">
        <label className="search">
          <span className="only-read">{t.search}</span>
          <input type="search" value={text} placeholder={t.search} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="aisles" role="group" aria-label={t.build}>
          {(['yours', ...AISLES] as const).map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={!wanted && aisle === a}
              onClick={() => {
                setAisle(a)
                setText('')
              }}
            >
              {a === 'yours' ? `${t.yours} (${basket.size})` : t.aisles[a]}
            </button>
          ))}
        </div>
      </div>
      {isFull ? <p role="status">{t.full(MOST_PRODUCTS)}</p> : null}
      {shown.length ? (
        <ul className="cards">
          {shown.map((i) => {
            const p = index.products[i]!
            const units = basket.get(i) ?? 0
            const price = priceAt(shop, from, month, i, promo)
            const { amount, unit } = content(p.size)
            const name = `${p[lang]} ${w.size(p.size)}`
            return (
              <li key={p.code} className={units ? 'card in' : 'card'}>
                <button
                  type="button"
                  className="pick"
                  disabled={!units && isFull}
                  aria-pressed={units > 0}
                  onClick={() => put(i, units ? 0 : 1)}
                >
                  <span className="n">
                    {p[lang]} {w.size(p.size)}
                  </span>
                  <span
                    className={price ? 'p' : 'p none'}
                    key={price?.value ?? 0}
                    style={{ '--letters': price ? w.wide(price.value) : 7 } as React.CSSProperties}
                  >
                    {price ? w.money(price.value) : t.notHere}
                  </span>
                  <span className="u">
                    {price && unit !== 'u' ? `${w.money(price.value / amount)} ${t.per[unit]}` : '\u00a0'}
                  </span>
                  <svg viewBox="0 0 95 1" preserveAspectRatio="none" aria-hidden="true">
                    <path d={bars(p.code)} />
                  </svg>
                  {units ? null : <span className="add">{t.add}</span>}
                </button>
                {units ? (
                  <div className="count">
                    <button type="button" aria-label={t.one(name)} onClick={() => put(i, units - 1)}>
                      −
                    </button>
                    <output aria-live="polite">{units}</output>
                    <button
                      type="button"
                      aria-label={t.more(name)}
                      disabled={units >= MOST_UNITS}
                      onClick={() => put(i, units + 1)}
                    >
                      +
                    </button>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
      {shown.length < found.length ? (
        <button type="button" className="solid more" onClick={() => setWhole(true)}>
          {t.showAll(found.length)}
        </button>
      ) : null}
      {found.length ? null : (
        <p className="nothing">{wanted ? t.nothing(text.trim()) : `${t.empty} ${t.emptyHelp}`}</p>
      )}
    </div>
  )
}
