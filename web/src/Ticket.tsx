import { type Basket, receipt } from './basket.ts'
import type { Catalogue, Region } from './data.ts'
import type { Lang } from './state.ts'
import type { Words, Writer } from './words.ts'

interface Props {
  index: Catalogue
  region: Region
  regionName: string
  shop: number
  basket: Basket
  from: number
  month: number
  promo: boolean
  lang: Lang
  t: Words
  w: Writer
  onShop: (shop: number) => void
}

/** The whole receipt of one shop, readable line by line. */
export function Ticket({ index, region, regionName, shop, basket, from, month, promo, lang, t, w, onShop }: Props) {
  const data = region.shops[shop]!
  const all = receipt(region, shop, [...basket.keys()].sort((a, b) => a - b), basket, from, month, promo)
  const both = all.lines.filter((l) => l.now && l.before)
  const listed = all.lines.filter((l) => l.now).length
  const now = both.reduce((s, l) => s + l.units * l.now!.value, 0)
  const before = both.reduce((s, l) => s + l.units * l.before!.value, 0)
  const start = w.month(index.months[from]!.month)
  const day = data.days[month]
  const growth = before ? (now / before - 1) * 100 : 0

  return (
    <aside className="till" id="ticket" aria-label={t.shop}>
      <div className="roll">
      <div className="slot" />
      <div className="ticket">
        <header>
          <label>
            <span className="only-read">{t.shop}</span>
            <select value={shop} onChange={(e) => onShop(Number(e.target.value))}>
              {region.shops.map((s, i) => (
                <option key={s.id} value={i}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <p>{day ? t.middle(w.count(data.branches), regionName, w.day(day)) : t.notYet}</p>
        </header>
        {basket.size ? (
          <ul>
            {all.lines.map((l) => {
              const p = index.products[l.product]!
              const rise = l.now && l.before ? l.units * (l.now.value - l.before.value) : 0
              return (
                <li key={p.code} className={l.now ? '' : 'none'}>
                  <span className="n" lang={p[lang] ? undefined : 'es'}>
                    {p[lang] ?? p.es} {w.size(p.size)}
                  </span>
                  <span className="v">{l.now ? w.money(l.units * l.now.value) : t.notHere}</span>
                  <span className="d">
                    {l.now ? (
                      <>
                        {l.units > 1 ? `${l.units} × ${w.money(l.now.value)}` : ''}
                        {l.units > 1 && (l.now.borrowed || l.before?.borrowed) ? '. ' : ''}
                        {l.now.borrowed ? t.borrowed : l.before?.borrowed ? t.borrowedFirst(start) : ''}
                      </>
                    ) : (
                      t.missingHere
                    )}
                  </span>
                  {l.now && l.before && month !== from ? (
                    <span className={rise > 0 ? 'r up' : 'r'}>
                      {rise ? `${rise > 0 ? '+' : '−'}${w.money(Math.abs(rise))}` : t.same}
                    </span>
                  ) : null}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="blank">{t.empty}</p>
        )}
        {listed ? (
          <div className="sum">
            <p className="big">
              <span>{t.now}</span>
              <span>{w.money(all.now)}</span>
            </p>
            {month === from ? null : before ? (
              <>
                <p>
                  <span>{t.before(start)}</span>
                  <span>{w.money(before)}</span>
                </p>
                <p className={now > before ? 'said up' : 'said'} role="status">
                  {now === before
                    ? t.notMoved
                    : now > before
                      ? t.stretched(w.money(now - before), w.percent(growth))
                      : t.shrank(w.money(before - now), w.percent(-growth))}
                </p>
                {both.length < listed ? <p className="note">{t.partial(both.length, listed)}</p> : null}
              </>
            ) : (
              <p className="note">{t.noBefore(start)}</p>
            )}
          </div>
        ) : null}
      </div>
      </div>
    </aside>
  )
}
