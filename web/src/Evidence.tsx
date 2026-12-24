import { useEffect, useState } from 'react'
import { type Evidence as Data, readEvidence } from './data.ts'
import type { Lang } from './state.ts'
import type { Words, Writer } from './words.ts'

/** What we measured against the statistics office, the good and the bad. */
export function Evidence({ updated, lang, t, w }: { updated: string; lang: Lang; t: Words; w: Writer }) {
  const [data, setData] = useState<Data | null>(null)
  useEffect(() => {
    readEvidence().then(setData, () => setData(null))
  }, [])
  if (!data) return null
  const most = Math.ceil(Math.max(...data.goods.flatMap((g) => [g.ours, g.official])) / 20) * 20
  const least = Math.min(0, Math.floor(Math.min(...data.goods.flatMap((g) => [g.ours, g.official])) / 10) * 10)
  const at = (v: number) => `${((v - least) / (most - least)) * 100}%`
  const { ours, everything_rises_alike, it_repeats } = data.three_months

  return (
    <section className="proof" aria-labelledby="proof">
      <div className="told">
        <h2 id="proof">{t.believeTitle}</h2>
        <p>{t.believe(w.percent(data.price_gap, 1), data.goods_within_10, data.goods.length)}</p>
        <p>{t.test(w.decimal(ours), w.decimal(everything_rises_alike), w.decimal(it_repeats))}</p>
        <h3>{t.weakTitle}</h3>
        <p>{t.weak(w.fine(data.whole_index.ours), w.fine(data.whole_index.repeat))}</p>
        <details>
          <summary>{t.promise(w.month(data.forecast[0]!.month), w.day(updated))}</summary>
          <table>
            <thead>
              <tr>
                <th scope="col">{t.promiseColumns.product}</th>
                <th scope="col">{t.promiseColumns.price}</th>
                <th scope="col">{t.promiseColumns.change}</th>
              </tr>
            </thead>
            <tbody>
              {data.forecast.map((f) => (
                <tr key={f.en}>
                  <th scope="row">{f[lang]}</th>
                  <td>{w.money(f.price)}</td>
                  <td>{w.signed(f.change, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>
      <table className="pairs" style={{ '--zero': at(0) } as React.CSSProperties}>
        <caption>
          {t.chart(w.month(data.since), w.month(data.until))}
          <span className="keys">
            <span className="key">{t.official}</span>
            <span className="key ours">{t.ours}</span>
          </span>
        </caption>
        <thead className="only-read">
          <tr>
            <th scope="col">{t.product}</th>
            <th scope="col">{t.official}</th>
            <th scope="col">{t.ours}</th>
          </tr>
        </thead>
        <tbody>
          {data.goods.map((g) => (
            <tr key={g.en}>
              <th scope="row">{g[lang]}</th>
              <td className="official">{w.percent(g.official)}</td>
              <td className="ours">
                <span className="wire" aria-hidden="true">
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
