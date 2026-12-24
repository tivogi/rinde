import { useCallback, useEffect, useMemo, useState } from 'react'
import { type Basket, compare, ranked, receipt, reported } from './basket.ts'
import { type Index, type Region, readIndex, readRegion } from './data.ts'
import { Evidence } from './Evidence.tsx'
import { Hanging } from './Hanging.tsx'
import { MapSection } from './MapSection.tsx'
import { Shelf } from './Shelf.tsx'
import { type Choice, opening, read, write } from './state.ts'
import { Ticket } from './Ticket.tsx'
import { Timeline } from './Timeline.tsx'
import { useReplay } from './useReplay.ts'
import { WORDS, writer } from './words.ts'

const browserLang = navigator.language
/** Before the catalogue arrives, the language can only come from the address or the browser. */
const firstLang = () => {
  const asked = new URLSearchParams(location.search).get('l')
  return asked === 'es' || asked === 'en' ? asked : browserLang.toLowerCase().startsWith('es') ? 'es' : 'en'
}

export function App() {
  const [index, setIndex] = useState<Index | null>(null)
  const [region, setRegion] = useState<Region | null>(null)
  const [choice, setChoice] = useState<Choice | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    setFailed(false)
    readIndex().then(
      (data) => {
        if (!alive) return
        setIndex(data)
        setChoice(read(location.search, data, browserLang))
      },
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
    }
  }, [attempt])

  const file = index?.regions.find((r) => r.id === choice?.region)?.file
  useEffect(() => {
    if (!file) return
    let alive = true
    setFailed(false)
    readRegion(file).then(
      (data) => alive && setRegion(data),
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
    }
  }, [file, attempt])

  useEffect(() => {
    if (index && choice) history.replaceState(null, '', write(choice, index) + location.hash)
  }, [index, choice])

  const lang = choice?.lang ?? firstLang()
  useEffect(() => {
    document.documentElement.lang = lang
    document.title = `Ticket Largo. ${WORDS[lang].title}`
  }, [lang])

  if (failed) {
    return (
      <main className="wait">
        <p role="alert">{WORDS[lang].failed}</p>
        <button type="button" className="solid" onClick={() => setAttempt((n) => n + 1)}>
          {WORDS[lang].retry}
        </button>
      </main>
    )
  }
  if (!index || !choice || !region) {
    return (
      <main className="wait">
        <p role="status">{WORDS[lang].loading}</p>
      </main>
    )
  }
  return <Page index={index} region={region} choice={choice} setChoice={setChoice} />
}

interface PageProps {
  index: Index
  region: Region
  choice: Choice
  setChoice: (change: (c: Choice | null) => Choice | null) => void
}

function Page({ index, region, choice, setChoice }: PageProps) {
  const { basket, from, month, promo, lang } = choice
  const t = WORDS[lang]
  const w = useMemo(() => writer(lang), [lang])
  const last = index.months.length - 1
  const change = useCallback((part: Partial<Choice>) => setChoice((c) => c && { ...c, ...part }), [setChoice])
  const replay = useReplay(from, last, (m) => change({ month: m }))
  const setMonth = (m: number) => {
    replay.stop()
    change({ month: m })
  }

  const comparison = useMemo(() => compare(region, basket, from, last, promo), [region, basket, from, last, promo])
  /** The order is that of the last month and stays put while the cart moves. */
  const order = useMemo(
    () =>
      ranked(comparison.shops.map((s) => receipt(region, s, comparison.products, basket, from, last, promo))).map(
        (r) => r.shop,
      ),
    [region, comparison, basket, from, last, promo],
  )
  /** The dearest line goes first, in the same place in every shop, so the letters shrink on the way down. */
  const sorted = useMemo(() => {
    const cost = (p: number) =>
      comparison.shops.reduce((sum, s) => sum + (reported(region.shops[s]!, last, p, promo) ?? 0), 0) * basket.get(p)!
    return [...comparison.products].sort((a, b) => cost(b) - cost(a))
  }, [region, comparison, basket, last, promo])
  const tallest = useMemo(() => {
    let most = 0
    for (const s of comparison.shops)
      for (let m = from; m <= last; m++)
        most = Math.max(most, receipt(region, s, comparison.products, basket, from, m, promo).now)
    return most
  }, [region, comparison, basket, from, last, promo])
  const receipts = order.map((s) => receipt(region, s, sorted, basket, from, month, promo))

  const asked = region.shops.findIndex((s) => s.id === choice.shop)
  /** Without a choice, the cheapest shop whose growth can be told. */
  const shop = asked >= 0 ? asked : (receipts.find((r) => r.before !== null)?.shop ?? order[0] ?? 0)
  const regionName = index.regions.find((r) => r.id === choice.region)![lang]

  const setBasket = (next: Basket) => {
    replay.stop()
    change({ basket: next })
  }
  const showTicket = (s: number) => {
    change({ shop: region.shops[s]!.id })
    document.getElementById('ticket')?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    })
  }

  return (
    <>
      <main>
        <div className="priced">
          <section className="offer" aria-labelledby="title">
            <header className="top">
              <p className="name">Ticket Largo</p>
              <div className="picks">
                <label>
                  <span>{t.region}</span>
                  <select value={choice.region} onChange={(e) => change({ region: e.target.value, shop: null })}>
                    {index.regions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r[lang]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>{t.since}</span>
                  <select
                    value={from}
                    onChange={(e) => {
                      replay.stop()
                      change({ from: Number(e.target.value), month: last })
                    }}
                  >
                    {index.months.slice(0, last).map((m, i) => (
                      <option key={m.month} value={i}>
                        {w.shortMonth(m.month)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>{t.kind}</span>
                  <select value={promo ? 'promo' : 'shelf'} onChange={(e) => change({ promo: e.target.value === 'promo' })}>
                    <option value="shelf">{t.shelf}</option>
                    <option value="promo">{t.promo}</option>
                  </select>
                </label>
              </div>
              <div className="langs" role="group" aria-label={t.language}>
                {(['es', 'en'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    lang={l}
                    aria-pressed={lang === l}
                    onClick={() => change({ lang: l })}
                  >
                    {l.toUpperCase()} <span className="only-read">{l === 'es' ? 'Español' : 'English'}</span>
                  </button>
                ))}
              </div>
            </header>
            <h1 id="title">{t.title}</h1>
            <Hanging
              index={index}
              region={region}
              basket={basket}
              comparison={comparison}
              receipts={receipts}
              tallest={tallest}
              from={from}
              month={month}
              lang={lang}
              t={t}
              w={w}
              onOpen={showTicket}
              onReset={() => setBasket(opening(index))}
            />
          </section>
          <section className="build" aria-labelledby="build">
            <Shelf
              index={index}
              shop={region.shops[shop]!}
              basket={basket}
              from={from}
              month={month}
              promo={promo}
              lang={lang}
              t={t}
              w={w}
              onChange={setBasket}
            />
            <Ticket
              index={index}
              region={region}
              regionName={regionName}
              shop={shop}
              basket={basket}
              from={from}
              month={month}
              promo={promo}
              lang={lang}
              t={t}
              w={w}
              onShop={(s) => change({ shop: region.shops[s]!.id })}
            />
          </section>
          <Timeline
            index={index}
            from={from}
            month={month}
            receipts={receipts}
            names={region.shops.map((s) => s.name)}
            t={t}
            w={w}
            onMonth={setMonth}
            onReplay={replay.start}
          />
        </div>
        <MapSection index={index} choice={choice} regionName={regionName} t={t} w={w} />
        <Evidence updated={index.updated} lang={lang} t={t} w={w} />
      </main>
      <footer className="fine">
        <h2>{t.small}</h2>
        <div>
          <p>{t.source(w.count(index.days_saved), w.count(index.prices_read), w.day(index.updated))}</p>
          <p>{t.rules}</p>
          <p>{t.gapNote}</p>
          <p>
            <strong>{t.notOfficial}</strong>
          </p>
          <p>
            {t.mapNote} {t.made}{' '}
            {import.meta.env.VITE_REPO ? <a href={import.meta.env.VITE_REPO}>{t.code}</a> : null}
          </p>
        </div>
      </footer>
    </>
  )
}
