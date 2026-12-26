import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type Basket, type Comparison, gaps, type Growth, growth, type Receipt, since } from './basket.ts'
import type { Catalogue, Region } from './data.ts'
import type { Lang } from './state.ts'
import type { Words, Writer } from './words.ts'

/** Height of a line of text before it is stretched, and how many times it may stretch. */
const LINE = 16
const MOST = 5
const SHORTEST = 250
/** A line that would be lower than this joins the others at the foot of its part. */
const LEAST = 11
/** Products named in a sentence before it says how many more there are. */
const NAMED = 3

interface Props {
  index: Catalogue
  region: Region
  basket: Basket
  comparison: Comparison
  receipts: Receipt[]
  /** The same receipts on the last month. They decide which lines share one row, so nothing jumps. */
  final: Receipt[]
  tallest: number
  from: number
  month: number
  lang: Lang
  t: Words
  w: Writer
  /** Products of the address that are not in the catalogue any more. */
  gone: number
  promo: boolean
  onOpen: (shop: number) => void
  onReset: () => void
  onFrom: (month: number) => void
}

type Part = 'was' | 'added'
interface Row {
  key: string
  products: number[]
}

/** The rows of one part of every receipt: a product each, largest first, and the small ones together. */
function rowsOf(final: Growth[][], part: Part, scale: number): Row[] {
  const usual = new Map<number, number>()
  for (const lines of final)
    for (const l of lines) usual.set(l.product, (usual.get(l.product) ?? 0) + (l[part] * scale) / final.length)
  const all = [...usual].filter(([, px]) => px > 0.2).sort((a, b) => b[1] - a[1])
  const small = all.filter(([, px]) => px < LEAST)
  const alone = small.length > 1 ? all.slice(0, all.length - small.length) : all
  const rows = alone.map(([p]) => ({ key: `${p}`, products: [p] }))
  return small.length > 1 ? [...rows, { key: 'rest', products: small.map(([p]) => p) }] : rows
}

/** The receipts of every shop hang side by side. One pixel is the same money in all of them. */
export function Hanging(props: Props) {
  const { index, region, basket, comparison, receipts, final, tallest, from, month, lang, t, w } = props
  const { gone, promo, onOpen, onReset, onFrom } = props
  const rail = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(SHORTEST)
  const [hot, setHot] = useState<number[]>([])

  useLayoutEffect(() => {
    const measure = () => {
      const top = (rail.current?.getBoundingClientRect().top ?? 0) + scrollY
      // The rest of a strip and the cart below grow with the letters.
      const letters = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / 16
      const under = (matchMedia('(max-height: 30rem)').matches ? 118 : 268) * letters
      const least = matchMedia('(max-width: 47.5rem)').matches ? SHORTEST + 70 : SHORTEST
      setRoom(Math.max(least, innerHeight - top - under))
    }
    measure()
    // The title takes other room when its type arrives, and that can be late.
    document.fonts.addEventListener('loadingdone', measure)
    addEventListener('resize', measure)
    return () => {
      document.fonts.removeEventListener('loadingdone', measure)
      removeEventListener('resize', measure)
    }
  }, [lang, comparison])

  const scale = room / tallest
  const told = useMemo(() => {
    const known = final.filter((r) => r.before !== null)
    return {
      was: rowsOf(final.map(growth), 'was', scale),
      added: rowsOf(known.map(growth), 'added', scale),
    }
  }, [final, scale])

  const nameOf = (p: number) => index.products[p]![lang] ?? index.products[p]!.es
  /** All of them if they are few. If not, the first ones and how many more there are. */
  const names = (list: number[]) =>
    w.list(list.length <= NAMED + 1 ? list.map(nameOf) : [...list.slice(0, NAMED).map(nameOf), t.andMore(list.length - NAMED)])
  /** New products have no price from the first month. Later on there may be one for all of them. */
  const { recent } = comparison
  const better = useMemo(
    () => (recent.length ? since(region, recent, index.months.length - 1, promo) : null),
    [recent, region, index, promo],
  )
  const absent = comparison.missing.filter((p) => !recent.includes(p))
  const lacks = useMemo(
    () => (comparison.missing.length || comparison.out.length ? gaps(region, basket, index.months.length - 1) : []),
    [comparison, region, basket, index],
  )
  const said = (
    <>
      {gone ? <p className="outside">{t.gone(gone)}</p> : null}
      {comparison.missing.length ? (
        <p className="outside">
          {comparison.products.length ? t.compares(comparison.products.length, basket.size) : null}{' '}
          {absent.length ? t.leftOut(absent.length, names(absent)) : null}{' '}
          {recent.length ? t.tooNew(recent.length, names(recent), w.month(index.months[from]!.month)) : null}{' '}
          {better !== null && better > from ? (
            <button type="button" className="link" onClick={() => onFrom(better)}>
              {t.compareSince(w.month(index.months[better]!.month))}
            </button>
          ) : null}
        </p>
      ) : null}
      {comparison.out.length && comparison.shops.length ? (
        <p className="outside">
          {t.shopsOut(w.list(comparison.out.map((s) => region.shops[s]!.name)), comparison.out.length === 1)}
        </p>
      ) : null}
      {lacks.length ? (
        <details className="lacks">
          <summary>{t.lacks}</summary>
          <dl>
            {lacks.map(({ shop, products }) => (
              <div key={shop}>
                <dt>{region.shops[shop]!.name}</dt>
                <dd>{w.list(products.map(nameOf))}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
    </>
  )
  const start = w.month(index.months[from]!.month)
  const here = w.month(index.months[month]!.month)

  if (!basket.size || !receipts.length) {
    return (
      <div className="verdict">
        <p className="say">{basket.size ? t.noCompare : t.empty}</p>
        <p>
          {basket.size ? null : `${t.emptyHelp} `}
          <button type="button" className="link" onClick={onReset}>
            {t.reset}
          </button>
        </p>
        {basket.size ? said : gone ? <p className="outside">{t.gone(gone)}</p> : null}
        <div className="rail bare" ref={rail} />
      </div>
    )
  }

  const paid = receipts.filter((r) => r.now > 0)
  const span = (values: number[]) => [w.money(Math.min(...values)), w.money(Math.max(...values))] as const
  const n = comparison.products.length
  const what = n === 1 ? names(comparison.products) : null
  const cheapest = paid.reduce((a, b) => (b.now < a.now ? b : a), paid[0]!)
  // Both ranges are over the same shops. One that was not there at the start is told apart.
  const both = paid.filter((r) => r.before !== null)
  const late = paid.filter((r) => r.before === null)
  const past = month < index.months.length - 1
  const when = past ? here : null

  return (
    <>
      <div className="verdict">
        <p className="say">
          {month === from || !both.length ? (
            t.range(what, n, when, ...span(paid.map((r) => r.now)))
          ) : (
            <>
              {t.range(what, n, when, ...span(both.map((r) => r.now)))}{' '}
              {t.rangeThen(start, ...span(both.map((r) => r.before!)))}
            </>
          )}
        </p>
        <ul className="legend">
          <li className="white">{t.legendWhite(start)}</li>
          <li className="red">{t.legendRed}</li>
          <li className="long">{t.legendLength}</li>
        </ul>
        {/* Its place is kept while the cart is in the months before they came, so the receipts do not jump. */}
        {final.some((r) => r.before === null) ? (
          <p className="outside late">
            {month !== from && both.length && late.length
              ? t.newcomers(late.map((r) => [region.shops[r.shop]!.name, w.money(r.now)] as const), start, past, w.list)
              : '\u00a0'}
          </p>
        ) : null}
        {said}
      </div>
      <div className="rail" ref={rail} style={{ '--shops': receipts.length, '--room': `${room}px` } as React.CSSProperties}>
        <ol className={hot.length ? 'strips pointing' : 'strips'} onPointerLeave={() => setHot([])}>
          {receipts.map((r) => {
            const shop = region.shops[r.shop]!
            const lines = growth(r)
            const units = new Map(r.lines.map((l) => [l.product, l.units]))
            const part = (kind: Part) =>
              told[kind].map((row) => {
                const mine = lines.filter((l) => row.products.includes(l.product))
                const pesos = mine.reduce((sum, l) => sum + l[kind], 0)
                const only = row.products.length === 1 ? row.products[0]! : null
                const count = only === null ? 1 : units.get(only)!
                const mark = kind === 'added' ? '+' : mine.some((l) => l.borrowed) ? '≈' : ''
                return (
                  <Line
                    key={row.key}
                    px={pesos * scale}
                    hot={row.products.some((p) => hot.includes(p))}
                    onPoint={() => setHot(row.products)}
                    name={
                      only === null
                        ? t.others(row.products.length)
                        : `${count > 1 ? `${count} ` : ''}${index.products[only]!.line}`
                    }
                    value={`${mark}${w.plain(pesos)}`}
                  />
                )
              })
            const rise = r.before ? (r.now / r.before - 1) * 100 : null
            // With a single supermarket there is nobody to be cheaper than.
            const best = r.shop === cheapest.shop && receipts.length > 1
            const isLonger = lines.some((l) => l.added > 0)
            return (
              <li key={shop.id} className={best ? 'strip low' : 'strip'}>
                <button type="button" className="tag" onClick={() => onOpen(r.shop)}>
                  <span className="only-read">{t.open}</span>
                  {/* A long name in one word may break where its second word begins. */}
                  <b>{shop.name.replace(/(\p{Ll})(\p{Lu})/u, '$1\u200b$2')}</b>
                  {best ? <small>{t.cheapest}</small> : null}
                </button>
                <div className={isLonger ? 'paper longer' : 'paper'} aria-hidden="true" onClick={() => onOpen(r.shop)}>
                  <div className="was">{part('was')}</div>
                  <div className="added">{part('added')}</div>
                </div>
                <p className="sum">
                  {r.now ? <b style={{ '--letters': w.wide(r.now) } as React.CSSProperties}>{w.money(r.now)}</b> : <span>{t.notYet}</span>}
                  {month === from || !r.now ? null : (
                    <small className={rise && rise > 0 ? 'up' : ''}>
                      {rise === null ? t.noStart(w.shortMonth(index.months[from]!.month)) : w.signed(rise)}
                    </small>
                  )}
                </p>
              </li>
            )
          })}
        </ol>
      </div>
    </>
  )
}

interface LineProps {
  px: number
  name: string
  value: string
  hot: boolean
  onPoint: () => void
}

/** One line of a receipt, as tall as its money. The letters stretch with it, up to a point. */
function Line({ px, name, value, hot, onPoint }: LineProps) {
  return (
    <div className={hot ? 'line hot' : 'line'} style={{ height: px }} onPointerEnter={onPoint}>
      <div style={{ transform: `scaleY(${Math.min(MOST, px / LINE)})`, opacity: px < LEAST * 0.6 ? 0 : 1 }}>
        <span>{name}</span>
        <span>{value}</span>
      </div>
    </div>
  )
}
