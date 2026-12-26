import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type Basket, compare, ranked, receipt } from './basket.ts'
import { type Catalogue, isHere, joinPrices, type Region, readGoods, readIndex, readPrices, readRegion } from './data.ts'
import { Evidence } from './Evidence.tsx'
import { Hanging } from './Hanging.tsx'
import { MapSection } from './MapSection.tsx'
import { Shelf } from './Shelf.tsx'
import { type Choice, opening, read, unknown, write } from './state.ts'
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
  const [index, setIndex] = useState<Catalogue | null>(null)
  const [region, setRegion] = useState<Region | null>(null)
  const [choice, setChoice] = useState<Choice | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  /** A region that did not load. The page stays on the one it had. */
  const [missing, setMissing] = useState<string | null>(null)
  /** Products of a shared address that are not compared any more. */
  const [gone, setGone] = useState(0)
  /** What did not load, to ask for it again: the whole catalogue or some prices. */
  const [late, setLate] = useState<(() => void) | null>(null)
  const wanted = useRef('')

  useEffect(() => {
    let alive = true
    setFailed(false)
    const open = async () => {
      let data = await readIndex()
      if (unknown(location.search, data).length) data = await readGoods(data)
      const first = read(location.search, data, browserLang)
      const { file } = data.regions.find((r) => r.id === first.region)!
      const [prices, more] = await Promise.all([readRegion(file), readPrices(data, file, first.basket.keys())])
      if (!alive) return
      setIndex(data)
      setRegion(joinPrices(prices, more))
      setChoice(first)
      setGone(unknown(location.search, data).length)
    }
    open().catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [attempt])

  const goTo = (id: string) => {
    wanted.current = id
    setMissing(null)
    const { file } = index!.regions.find((r) => r.id === id)!
    Promise.all([readRegion(file), readPrices(index!, file, choice!.basket.keys())]).then(
      ([prices, more]) => {
        if (wanted.current !== id) return
        setRegion(joinPrices(prices, more))
        setChoice((c) => c && { ...c, region: id, shop: null, town: null })
      },
      () => wanted.current === id && setMissing(id),
    )
  }

  /** Brings the whole catalogue when somebody is about to look for something in it. */
  const fetchGoods = useCallback(() => {
    if (!index || index.types.length) return
    setLate(null)
    readGoods(index).then(
      (whole) => startTransition(() => setIndex(whole)),
      () => setLate(() => fetchGoods),
    )
  }, [index])

  /** Brings the prices of the products on screen, and of those in the cart. */
  const place = region?.region
  const fetchPrices = useCallback(
    (products: readonly number[]) => {
      if (!index || !place) return
      setLate(null)
      readPrices(index, index.regions.find((r) => r.id === place)!.file, products).then(
        (more) => setRegion((now) => (now?.region === place ? joinPrices(now, more) : now)),
        () => setLate(() => () => fetchPrices(products)),
      )
    },
    [index, place],
  )

  useEffect(() => {
    if (index && choice) history.replaceState(null, '', write(choice, index) + location.hash)
  }, [index, choice])

  const lang = choice?.lang ?? firstLang()
  useEffect(() => {
    document.documentElement.lang = lang
    document.title = `Rinde. ${WORDS[lang].title}`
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
  return (
    <Page
      index={index}
      region={region}
      choice={choice}
      setChoice={setChoice}
      missing={missing}
      gone={gone}
      late={late}
      onRegion={goTo}
      onGoods={fetchGoods}
      onPrices={fetchPrices}
    />
  )
}

interface PageProps {
  index: Catalogue
  region: Region
  choice: Choice
  setChoice: (change: (c: Choice | null) => Choice | null) => void
  missing: string | null
  gone: number
  late: (() => void) | null
  onRegion: (id: string) => void
  onGoods: () => void
  onPrices: (products: readonly number[]) => void
}

function Page(props: PageProps) {
  const { index, region, choice, setChoice, missing, gone, late, onRegion, onGoods, onPrices } = props
  const { from, month, promo, lang } = choice
  /** A product counts from the moment its prices are here, so nothing is said to be missing before looking. */
  const basket = useMemo(
    () => new Map([...choice.basket].filter(([p]) => isHere(index, region, p))),
    [index, region, choice.basket],
  )
  const coming = [...choice.basket.keys()].filter((p) => !isHere(index, region, p)).join()
  useEffect(() => {
    if (coming) onPrices(coming.split(',').map(Number))
  }, [coming, onPrices])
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
  const final = useMemo(
    () => ranked(comparison.shops.map((s) => receipt(region, s, comparison.products, basket, from, last, promo))),
    [region, comparison, basket, from, last, promo],
  )
  const tallest = useMemo(() => {
    let most = 0
    for (const s of comparison.shops)
      for (let m = from; m <= last; m++)
        most = Math.max(most, receipt(region, s, comparison.products, basket, from, m, promo).now)
    return most
  }, [region, comparison, basket, from, last, promo])
  const receipts = final.map((r) => receipt(region, r.shop, comparison.products, basket, from, month, promo))

  const asked = region.shops.findIndex((s) => s.id === choice.shop)
  /** Without a choice, the cheapest shop whose growth can be told. */
  const shop = asked >= 0 ? asked : (receipts.find((r) => r.before !== null)?.shop ?? final[0]?.shop ?? 0)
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
              <p className="name">
                Rinde <small>{t.motto}</small>
              </p>
              <div className="picks">
                <label>
                  <span>{t.region}</span>
                  <select value={choice.region} onChange={(e) => onRegion(e.target.value)}>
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
            {missing ? (
              <p className="missing" role="alert">
                {t.regionFailed(index.regions.find((r) => r.id === missing)![lang])}{' '}
                <button type="button" className="link" onClick={() => onRegion(missing)}>
                  {t.retry}
                </button>
              </p>
            ) : null}
            <h1 id="title">{t.title}</h1>
            <Hanging
              index={index}
              region={region}
              basket={basket}
              comparison={comparison}
              receipts={receipts}
              final={final}
              tallest={tallest}
              from={from}
              month={month}
              lang={lang}
              t={t}
              w={w}
              gone={gone}
              promo={promo}
              onOpen={showTicket}
              onReset={() => setBasket(opening(index))}
              onFrom={(m) => change({ from: m, month: last })}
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
          <section className="build" aria-labelledby="build">
            <Shelf
              index={index}
              region={region}
              shop={shop}
              basket={choice.basket}
              from={from}
              month={month}
              promo={promo}
              lang={lang}
              t={t}
              w={w}
              late={late}
              onGoods={onGoods}
              onPrices={onPrices}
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
        </div>
        <MapSection
          index={index}
          choice={choice}
          regionName={regionName}
          t={t}
          w={w}
          onTown={(town) => change({ town })}
        />
        <Evidence lang={lang} t={t} w={w} />
      </main>
      <footer className="fine">
        <h2>{t.small}</h2>
        <div>
          <p>{t.source(w.count(index.days_saved), w.count(index.prices_read), w.day(index.updated))}</p>
          <p>
            {t.rules} {t.offers}
          </p>
          <p>
            {t.oneDay} {t.gapNote}
          </p>
          <p>
            <strong>{t.notOfficial}</strong>
          </p>
          <p>{t.mapNote}</p>
          <p>
            {t.meaning}{' '}
            <strong>{t.made}</strong>{' '}
            {import.meta.env.VITE_REPO ? <a href={import.meta.env.VITE_REPO}>{t.code}</a> : null}
          </p>
        </div>
      </footer>
    </>
  )
}
