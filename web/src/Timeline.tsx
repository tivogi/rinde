import { useRef } from 'react'
import type { Receipt } from './basket.ts'
import type { Index } from './data.ts'
import type { Words, Writer } from './words.ts'

interface Props {
  index: Index
  from: number
  month: number
  receipts: Receipt[]
  names: string[]
  t: Words
  w: Writer
  onMonth: (month: number) => void
  onReplay: () => void
}

const DAY = 86_400_000
const time = (day: string) => Date.parse(`${day}T12:00:00Z`)

/** The cart moves over real dates, so months without data leave a hole. It stays in view while prices do. */
export function Timeline({ index, from, month, receipts, names, t, w, onMonth, onReplay }: Props) {
  const track = useRef<HTMLDivElement>(null)
  const last = index.months.length - 1
  const days = index.months.map((m) => time(m.day))
  const start = days[from]!
  const length = days[last]! - start
  const at = (i: number) => ((days[i]! - start) / length) * 100
  const holes = days.flatMap((d, i) => (i > from && d - days[i - 1]! > 60 * DAY ? [i] : []))
  const step = Math.max(1, Math.ceil((last - from) / 5))
  const labels = Array.from({ length: last - from + 1 }, (_, i) => from + i).filter(
    (i) => i === from || i === last || ((i - from) % step === 0 && last - i >= step * 0.7),
  )
  const paid = receipts.filter((r) => r.now > 0)
  const cheap = paid.reduce<Receipt | null>((a, b) => (!a || b.now < a.now ? b : a), null)
  const dear = paid.reduce<Receipt | null>((a, b) => (!a || b.now > a.now ? b : a), null)
  const current = index.months[month]!

  /**
   * The month whose mark is nearest to the pointer. The marks are at their real dates, which no range input
   * can do, so the input below only serves the keyboard and whoever listens to the page.
   */
  const point = (x: number) => {
    const box = track.current!.getBoundingClientRect()
    const wanted = ((x - box.left) / box.width) * 100
    let best = from
    for (let i = from; i <= last; i++) if (Math.abs(at(i) - wanted) < Math.abs(at(best) - wanted)) best = i
    if (best !== month) onMonth(best)
  }

  return (
    <section className="week" aria-label={t.timeline}>
      <div className="road">
        <div
          className="track"
          ref={track}
          onPointerDown={(e) => {
            if (e.button) return
            e.currentTarget.setPointerCapture(e.pointerId)
            point(e.clientX)
          }}
          onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && point(e.clientX)}
        >
          <svg className="way" aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none">
            {holes.map((i) => (
              <rect key={i} x={at(i - 1)} width={at(i) - at(i - 1)} y="0" height="10" />
            ))}
          </svg>
          {holes.map((i) => (
            <span key={i} className="hole" style={{ left: `${(at(i - 1) + at(i)) / 2}%` }}>
              {t.gap}
            </span>
          ))}
          {index.months.map((m, i) =>
            i < from ? null : <i key={m.month} className="tick" style={{ left: `${at(i)}%` }} />,
          )}
          <svg className="cart" viewBox="0 0 84 66" aria-hidden="true" style={{ left: `${at(month)}%` }}>
            <path d="M3 7h10l10 36h44" className="frame" />
            <path d="M17 15h62l-9 24H24z" className="basket" />
            <path d="M31 15l4 24M45 15l1 24M61 15l-3 24M20 27h54" className="wire" />
            <circle cx="29" cy="55" r="7" />
            <circle cx="62" cy="55" r="7" />
          </svg>
          <input
            type="range"
            min={from}
            max={last}
            value={month}
            aria-label={t.timeline}
            aria-valuetext={w.month(current.month)}
            onChange={(e) => onMonth(Number(e.target.value))}
          />
        </div>
        <div className="dates" aria-hidden="true">
          {labels.map((i) => (
            <span key={i} style={{ left: `${at(i)}%` }}>
              {w.shortMonth(index.months[i]!.month)}
            </span>
          ))}
        </div>
      </div>
      <div className="where">
        <p className="now">
          {w.month(current.month)} <small>{t.dayOf(w.dayOfMonth(current.day))}</small>
        </p>
        {cheap && dear ? (
          <p className="ends">
            <span>
              {names[cheap.shop]}, <b>{w.money(cheap.now)}</b>
            </span>
            {dear.now > cheap.now ? <span>{t.dearer(names[dear.shop]!, w.money(dear.now - cheap.now))}</span> : null}
          </p>
        ) : null}
        <button type="button" onClick={onReplay} aria-label={t.replay} title={t.replay}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12a7 7 0 1 0 2.2-5.1M7.6 2.6v4.6h4.6" />
          </svg>
        </button>
      </div>
    </section>
  )
}
