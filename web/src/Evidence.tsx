import { useEffect, useState } from 'react'
import { type Evidence as Data, readEvidence } from './data.ts'
import type { Lang } from './state.ts'
import type { Words, Writer } from './words.ts'

/** What we measured against the statistics office, the good and the bad. */
export function Evidence({ lang, t, w }: { lang: Lang; t: Words; w: Writer }) {
  const [data, setData] = useState<Data | null>(null)
  useEffect(() => {
    readEvidence().then(setData, () => setData(null))
  }, [])
  if (!data) return null
  const values = data.goods.flatMap((g) => [g.ours, g.official])
  const most = Math.ceil(Math.max(...values) / 20) * 20
  const least = Math.min(0, Math.floor(Math.min(...values) / 10) * 10)
  const at = (v: number) => `${((v - least) / (most - least)) * 100}%`
  const marks = Array.from({ length: Math.floor(most / 50) + 1 }, (_, i) => i * 50)
  const { foods, other_goods: others, one_month: month, whole_index: index, forecast } = data

  return (
    <section className="proof" aria-labelledby="proof">
      <div className="told">
        <h2 id="proof">{t.believeTitle}</h2>
        <p>{t.believe(data.goods.length, w.percent(data.price_gap, 1), w.percent(data.within_10))}</p>
        <p>{t.test(w.decimal(foods.ours), w.decimal(foods.everything_rises_alike), w.decimal(foods.it_repeats))}</p>
        <h3>{t.weakTitle}</h3>
        <p>
          {t.weakGoods(
            w.decimal(others.ours),
            w.decimal(others.everything_rises_alike),
            w.decimal(month.ours),
            w.decimal(month.everything_rises_alike),
          )}
        </p>
        <p>{t.weak(w.fine(index.ours), w.fine(index.repeat))}</p>
        {forecast ? (
          <details>
            <summary>{t.promise(w.month(forecast.month), w.day(forecast.written))}</summary>
            <table>
              <thead>
                <tr>
                  <th scope="col">{t.promiseColumns.product}</th>
                  <th scope="col">{t.promiseColumns.price}</th>
                  <th scope="col">{t.promiseColumns.change}</th>
                </tr>
              </thead>
              <tbody>
                {forecast.goods.map((f) => (
                  <tr key={f.en}>
                    <th scope="row">{f[lang]}</th>
                    <td>{w.money(f.price)}</td>
                    <td>{w.signed(f.change, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        ) : null}
      </div>
      <table className="pairs" style={{ '--zero': at(0) } as React.CSSProperties}>
        <caption>{t.chart(w.month(data.since), w.month(data.until))}</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="only-read">{t.product}</span>
            </th>
            <th scope="col" className="key">
              {t.official}
            </th>
            <th scope="col">
              <span className="axis" aria-hidden="true">
                {marks.map((m) => (
                  <i key={m} style={{ left: at(m) }}>
                    {w.percent(m)}
                  </i>
                ))}
              </span>
              <span className="key ours">{t.ours}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {data.goods.map((g) => (
            <tr key={g.en}>
              <th scope="row">{g[lang]}</th>
              <td className="official">{w.percent(g.official)}</td>
              <td className="ours">
                <span className="wire" aria-hidden="true">
                  {marks.map((m) => (
                    <i key={m} className="mark" style={{ left: at(m) }} />
                  ))}
                  <i
                    className="join"
                    style={{ left: at(Math.min(g.ours, g.official)), right: `calc(100% - ${at(Math.max(g.ours, g.official))})` }}
                  />
                  <i className="dot official" style={{ left: at(g.official) }} />
                  <i className="dot ours" style={{ left: at(g.ours) }} />
                </span>
                {w.percent(g.ours)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
