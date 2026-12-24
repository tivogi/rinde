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

  return (
    <div className="week">
      <div className="road">
        <div className="track">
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
            aria-valuetext={w.month(index.months[month]!.month)}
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
        <p className="now">{w.month(index.months[month]!.month)}</p>
        {cheap && dear ? (
          <p>
            <b>{w.money(cheap.now)}</b> {names[cheap.shop]}
            {dear.now > cheap.now ? (
              <>
                <br />
                <b>+{w.money(dear.now - cheap.now)}</b> {names[dear.shop]}
              </>
            ) : null}
          </p>
        ) : null}
        <button type="button" onClick={onReplay} aria-label={t.replay} title={t.replay}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12a7 7 0 1 0 2.2-5.1M7.6 2.6v4.6h4.6" />
          </svg>
        </button>
      </div>
    </div>
  )
}
