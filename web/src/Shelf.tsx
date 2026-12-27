import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { bars } from './barcode.ts'
import { type Basket, cheapestAt, priceAt } from './basket.ts'
import { AISLES, type Aisle, type Catalogue, isHere, type Region } from './data.ts'
import { finder } from './search.ts'
import { type Lang, MOST_PRODUCTS, MOST_UNITS } from './state.ts'
import { content } from './unit.ts'
import type { Words, Writer } from './words.ts'

/** Products shown before asking for more: four rows on a phone, three on a wide screen. */
const FEW = () => (matchMedia('(max-width: 47.5rem)').matches ? 8 : 18)

interface Props {
  index: Catalogue
  region: Region
  /** The supermarket of the long receipt, by its place in the region. */
  shop: number
  basket: Basket
  from: number
  month: number
  promo: boolean
  lang: Lang
  t: Words
  w: Writer
  /** Something did not load, and this asks for it again. */
  late: (() => void) | null
  onGoods: () => void
  onPrices: (products: readonly number[]) => void
  onChange: (basket: Basket) => void
}

export function Shelf(props: Props) {
  const { index, region, shop, basket, from, month, promo, lang, t, w, late, onGoods, onPrices, onChange } = props
  const [aisle, setAisle] = useState<Aisle | 'yours'>('pantry')
  const [type, setType] = useState<number | null>(null)
  const [text, setText] = useState('')
  const [rows, setRows] = useState(1)
  const list = useRef<HTMLUListElement>(null)
  const jump = useRef<number | null>(null)
  const wanted = useDeferredValue(text).trim()
  const whole = index.types.length > 0

  /** The first products are always on the shelf. The rest, only where two companies can be compared. */
  const bit = 1 << index.regions.findIndex((r) => r.id === region.region)
  const isSold = useCallback((p: number) => p < index.first || ((index.products[p]!.regions ?? 0) & bit) > 0, [index, bit])
  const find = useMemo(() => finder(index), [index])
  const answer = useMemo(() => (wanted ? find(wanted) : null), [find, wanted])

  const inAisle = useMemo(
    () => index.products.flatMap((p, i) => (p.aisle === aisle && isSold(i) ? [i] : [])),
    [index, aisle, isSold],
  )
  const types = useMemo(() => {
    const count = new Map<number, number>()
    for (const p of inAisle) {
      const kind = index.products[p]!.type
      if (kind !== undefined) count.set(kind, (count.get(kind) ?? 0) + 1)
    }
    return [...count].sort((a, b) => a[0] - b[0])
  }, [index, inAisle])
  const found = answer
    ? answer.found.filter(isSold)
    : aisle === 'yours'
      ? [...basket.keys()].sort((a, b) => a - b)
      : type === null
        ? inAisle
        : inAisle.filter((p) => index.products[p]!.type === type)

  const few = FEW()
  /** Hiding two or three would cost a tap and save nothing. */
  const shown = aisle === 'yours' && !answer ? found : found.length <= few * rows + 3 ? found : found.slice(0, few * rows)
  const coming = shown.filter((p) => !isHere(index, region, p)).join()

  useEffect(() => setRows(1), [aisle, type, wanted, region.region])
  useEffect(() => {
    if (coming) onPrices(coming.split(',').map(Number))
  }, [coming, onPrices])
  /** After asking for more, whoever uses the keyboard goes on from the first new one. */
  useEffect(() => {
    if (jump.current === null) return
    list.current?.children[jump.current]?.querySelector('button')?.focus()
    jump.current = null
  })

  const put = (product: number, units: number) => {
    const next = new Map(basket)
    if (units > 0) next.set(product, Math.min(units, MOST_UNITS))
    else next.delete(product)
    onChange(next)
  }
  const isFull = basket.size >= MOST_PRODUCTS
  /** Found, but not in this region. */
  const away = answer && !found.length ? answer.found.reduce((all, p) => all | (index.products[p]!.regions ?? 0), 0) : 0

  return (
    <div className="shelves">
      <h2 id="build">{t.build}</h2>
      <p className="help">
        {t.compared(w.count(index.whole.products), w.count(index.whole.prices))} {t.buildHelp}
      </p>
      <div className="find">
        <label className="search">
          <span className="only-read">{t.search}</span>
          <input
            type="search"
            value={text}
            placeholder={t.search}
            autoComplete="off"
            enterKeyHint="search"
            onFocus={onGoods}
            onChange={(e) => {
              setText(e.target.value)
              onGoods()
            }}
          />
        </label>
        <div className="aisles" role="group" aria-label={t.build}>
          {(['yours', ...AISLES] as const).map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={!wanted && aisle === a}
              onClick={() => {
                setAisle(a)
                setType(null)
                setText('')
                onGoods()
              }}
            >
              {a === 'yours' ? `${t.yours} (${basket.size})` : t.aisles[a]}
            </button>
          ))}
        </div>
        {!answer && types.length > 1 ? (
          <label className="kind">
            <span>{t.type}</span>
            <select value={type ?? ''} onChange={(e) => setType(e.target.value ? Number(e.target.value) : null)}>
              <option value="">{t.allTypes(w.count(inAisle.length))}</option>
              {types.map(([kind, n]) => (
                <option key={kind} value={kind}>
                  {index.types[kind]![lang]} ({w.count(n)})
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <p className="answer" role="status">
        {isFull ? t.full(MOST_PRODUCTS) : null}
        {!isFull && answer && found.length
          ? answer.guessed
            ? t.guessed(wanted, found.length)
            : t.found(w.count(found.length), found.length)
          : null}
        {!whole && !late && answer ? ` ${t.searching}` : null}
      </p>
      {late ? (
        <p className="answer" role="alert">
          {t.failed}{' '}
          <button type="button" className="link" onClick={late}>
            {t.retry}
          </button>
        </p>
      ) : null}
      {shown.length ? (
        <ul className="cards" ref={list}>
          {shown.map((p) => {
            const product = index.products[p]!
            const units = basket.get(p) ?? 0
            const known = isHere(index, region, p)
            const mine = known ? priceAt(region.shops[shop]!, from, month, p, promo) : null
            /** Where the supermarket of the receipt does not list it, the cheapest of those that do. */
            const other = known && !mine ? cheapestAt(region, from, month, p, promo) : null
            const price = mine ?? other?.price ?? null
            const { amount, unit } = content(product.size)
            const title = `${product[lang] ?? product.es} ${w.size(product.size)}`.trim()
            const code = bars(product.code)
            const spanish = lang === 'en' && !product.en ? 'es' : undefined
            return (
              <li key={product.code} className={units ? 'card in' : 'card'}>
                <button
                  type="button"
                  className="pick"
                  disabled={!units && isFull}
                  aria-pressed={units > 0}
                  onClick={() => put(p, units ? 0 : 1)}
                >
                  <span className="n">
                    {spanish && product.type !== undefined ? <small>{index.types[product.type]!.en}</small> : null}
                    <span lang={spanish}>{title}</span>
                  </span>
                  <span
                    className={price ? 'p' : 'p none'}
                    key={price?.value ?? 0}
                    style={{ '--letters': price ? w.wide(price.value) : 7 } as React.CSSProperties}
                  >
                    {price ? w.money(price.value) : known ? t.notHere : '…'}
                  </span>
                  <span className="u">
                    {price && unit !== 'u' ? `${w.money(price.value / amount)} ${t.per[unit]}` : '\u00a0'}
                  </span>
                  {other ? <span className="at">{t.onlyAt(region.shops[other.shop]!.name)}</span> : null}
                  <svg viewBox={`0 0 ${code.width} 1`} preserveAspectRatio="none" aria-hidden="true">
                    <path d={code.path} />
                  </svg>
                  {units ? null : <span className="add">{t.add}</span>}
                </button>
                {units ? (
                  <div className="count">
                    <button type="button" aria-label={t.one(title)} onClick={() => put(p, units - 1)}>
                      −
                    </button>
                    <output aria-live="polite">{units}</output>
                    <button
                      type="button"
                      aria-label={t.more(title)}
                      disabled={units >= MOST_UNITS}
                      onClick={() => put(p, units + 1)}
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
      {shown.length < found.length || (!whole && !answer && aisle !== 'yours') ? (
        <p className="rest">
          <button
            type="button"
            className="solid"
            onClick={() => {
              jump.current = shown.length
              setRows(rows + 1)
              onGoods()
            }}
          >
            {t.showMore}
          </button>{' '}
          {whole ? t.shown(w.count(shown.length), w.count(found.length)) : null}
        </p>
      ) : null}
      {found.length ? null : (
        <p className="nothing">
          {!answer
            ? `${t.empty} ${t.emptyHelp}`
            : away
              ? t.elsewhere(wanted, w.list(index.regions.filter((_, r) => away & (1 << r)).map((r) => r[lang])))
              : whole
                ? t.nothing(wanted)
                : null}
        </p>
      )}
    </div>
  )
}
