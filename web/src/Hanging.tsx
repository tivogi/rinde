import { useLayoutEffect, useRef, useState } from 'react'
import type { Basket, Comparison, Receipt } from './basket.ts'
import type { Index, Region } from './data.ts'
import type { Lang } from './state.ts'
import type { Words, Writer } from './words.ts'

/** Height of a line of text before it is stretched. */
const LINE = 16
const SHORTEST = 360

interface Props {
  index: Index
  region: Region
  basket: Basket
  comparison: Comparison
  receipts: Receipt[]
  tallest: number
  from: number
  month: number
  lang: Lang
  t: Words
  w: Writer
  onOpen: (shop: number) => void
  onReset: () => void
}

/** The receipts of every shop hang side by side. One pixel is the same money in all of them. */
export function Hanging(props: Props) {
  const { index, region, basket, comparison, receipts, tallest, from, month, lang, t, w, onOpen, onReset } = props
  const rail = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(SHORTEST)
  const [hot, setHot] = useState<number | null>(null)

  useLayoutEffect(() => {
    const measure = () => {
      const top = (rail.current?.getBoundingClientRect().top ?? 0) + scrollY
      setRoom(Math.max(SHORTEST, innerHeight - top - (innerWidth < 760 ? 262 : 240)))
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

  const names = (list: number[]) => w.list(list.map((p) => `${index.products[p]![lang]}`))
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
        <div className="rail bare" ref={rail} />
      </div>
    )
  }

  const paid = receipts.filter((r) => r.now > 0)
  const span = (values: number[]) => [w.money(Math.min(...values)), w.money(Math.max(...values))] as const
  const [low, high] = span(paid.map((r) => r.now))
  const olds = paid.flatMap((r) => (r.before === null ? [] : [r.before]))
  const n = comparison.products.length
  const cheapest = paid.reduce((a, b) => (b.now < a.now ? b : a), paid[0]!)
  const scale = room / tallest

  return (
    <>
      <div className="verdict">
        <p className="say">
          {month === from ? (
            t.rangeOnly(n, here, low, high)
          ) : (
            <>
              {t.range(n, low, high)} {olds.length ? t.rangeThen(start, ...span(olds)) : null}
            </>
          )}
        </p>
        <ul className="legend">
          <li>{t.legendLength}</li>
          <li className="white">{t.legendWhite(start)}</li>
          <li className="red">{t.legendRed}</li>
        </ul>
      </div>
      <div className="rail" ref={rail} style={{ '--shops': receipts.length } as React.CSSProperties}>
        <ol className={hot === null ? 'strips' : 'strips pointing'} onPointerLeave={() => setHot(null)}>
          {receipts.map((r) => {
            const shop = region.shops[r.shop]!
            const mark = (r.before ?? 0) * scale
            const height = r.now * scale
            const lines = r.lines.map((l) => {
              const px = l.now ? l.units * l.now.value * scale : 0
              return (
                <div
                  key={l.product}
                  className={hot === l.product ? 'line hot' : 'line'}
                  style={{ height: px }}
                  onPointerEnter={() => setHot(l.product)}
                >
                  <div style={{ transform: `scaleY(${px / LINE})` }}>
                    <span>
                      {l.units > 1 ? `${l.units} ` : ''}
                      {index.products[l.product]!.line}
                    </span>
                    <span>{l.now ? `${l.now.borrowed ? '≈' : ''}${w.plain(l.units * l.now.value)}` : ''}</span>
                  </div>
                </div>
              )
            })
            const growth = r.before ? (r.now / r.before - 1) * 100 : null
            const best = r.shop === cheapest.shop
            return (
              <li key={shop.id} className={best ? 'strip low' : 'strip'}>
                <button type="button" className="tag" onClick={() => onOpen(r.shop)}>
                  <span className="only-read">{t.open}</span>
                  {/* A long name in one word may break where its second word begins. */}
                  <b>{shop.name.replace(/(\p{Ll})(\p{Lu})/u, '$1\u200b$2')}</b>
                  {best ? <small>{t.cheapest}</small> : null}
                </button>
                <div className="paper" aria-hidden="true" onClick={() => onOpen(r.shop)}>
                  <div className="ink" style={{ height }}>
                    {lines}
                  </div>
                  {r.before === null ? null : (
                    <div className="ink added" style={{ height, clipPath: `inset(${mark}px 0 -12px 0)` }}>
                      {lines}
                    </div>
                  )}
                </div>
                <p className="sum">
                  {r.now ? <b style={{ '--letters': w.wide(r.now) } as React.CSSProperties}>{w.money(r.now)}</b> : <span>{t.notYet}</span>}
                  {month === from || !r.now ? null : (
                    <small className={growth && growth > 0 ? 'up' : ''}>
                      {growth === null ? t.noStart(w.shortMonth(index.months[from]!.month)) : w.signed(growth)}
                    </small>
                  )}
                </p>
              </li>
            )
          })}
        </ol>
      </div>
      {comparison.missing.length || comparison.out.length ? (
        <p className="outside">
          {comparison.missing.length ? t.leftOut(n, basket.size, names(comparison.missing)) : null}{' '}
          {comparison.out.length
            ? t.shopsOut(w.list(comparison.out.map((s) => region.shops[s]!.name)), comparison.out.length === 1)
            : null}
        </p>
      ) : null}
    </>
  )
}
