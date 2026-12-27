import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { byChain, distance, quantile, rate } from './basket.ts'
import { type Branches, type Catalogue, readBranches, readBranchRows, readOutline, type Ring } from './data.ts'
import { between, draw, fit, project, type Size, type View } from './map.ts'
import type { Choice } from './state.ts'
import type { Words, Writer } from './words.ts'

interface Props {
  index: Catalogue
  choice: Choice
  regionName: string
  t: Words
  w: Writer
  onTown: (town: string | null) => void
}

const FLIGHT = 700
const LISTED = 7
/** Branches needed to say what most of them ask. */
const MANY = 10
const NEAR = [3, 8, 20, 60, 150]
/** To the nearest thousand: the ends of a scale of colours do not need more. */
const round = (pesos: number) => Math.round(pesos / 1000) * 1000
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
const COUNTRY = [
  { lat: -21.9, lng: -73.4 },
  { lat: -55, lng: -53.8 },
]

interface Town {
  name: string
  lat: number
  lng: number
  branches: number
}

function townsOf(branches: Branches): Town[] {
  const groups = new Map<string, { lat: number; lng: number }[]>()
  for (const b of branches.all) {
    const group = groups.get(b.town)
    if (group) group.push(b)
    else groups.set(b.town, [b])
  }
  const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]!
  return [...groups]
    .map(([name, all]) => ({
      name,
      lat: middle(all.map((b) => b.lat)),
      lng: middle(all.map((b) => b.lng)),
      branches: all.length,
    }))
    .sort((a, b) => b.branches - a.branches)
}

export function MapSection({ index, choice, regionName, t, w, onTown }: Props) {
  const section = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const seen = useRef<View | null>(null)
  const id = useId()
  const [branches, setBranches] = useState<Branches | null>(null)
  const [land, setLand] = useState<Ring[]>([])
  const [failed, setFailed] = useState(false)
  /** The cart as the map shows it: a product joins when its prices arrive. */
  const [basket, setBasket] = useState(choice.basket)
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })
  const [text, setText] = useState(choice.town ?? '')
  const [country, setCountry] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)

  /** The map weighs more than the rest of the page, so it loads when it comes near. */
  useEffect(() => {
    const load = () => {
      Promise.all([readBranches(index.first), readOutline()]).then(
        ([b, o]) => {
          setBranches(b)
          setLand(o)
        },
        () => setFailed(true),
      )
    }
    const watch = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return
        watch.disconnect()
        load()
      },
      { rootMargin: '900px' },
    )
    watch.observe(section.current!)
    return () => watch.disconnect()
  }, [index.first])

  const isReady = branches !== null
  const howMany = branches?.all.length ?? 0
  useEffect(() => {
    let alive = true
    const wanted = [...choice.basket.keys()].filter((p) => p >= index.first)
    if (!isReady || !wanted.length) {
      setBasket(choice.basket)
      return
    }
    readBranchRows(index, howMany, wanted).then(
      (found) => {
        if (!alive) return
        setBranches((now) => now && { ...now, more: new Map([...(now.more ?? []), ...found.flatMap((rows) => [...rows])]) })
        setBasket(choice.basket)
        setFailed(false)
      },
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
    }
  }, [index, choice.basket, isReady, howMany])

  useEffect(() => {
    const watch = new ResizeObserver(([e]) => {
      if (e) setSize({ width: e.contentRect.width, height: e.contentRect.height })
    })
    watch.observe(canvas.current!)
    return () => watch.disconnect()
  }, [])

  const region = useRef(choice.region)
  useEffect(() => {
    if (region.current === choice.region) return
    region.current = choice.region
    setText('')
    setCountry(false)
    setPicked(null)
  }, [choice.region])

  const towns = useMemo(() => (branches ? townsOf(branches) : []), [branches])
  const town = useMemo(() => towns.find((x) => x.name === choice.town) ?? null, [towns, choice.town])
  const rated = useMemo(
    () => (branches ? rate(branches, basket, choice.promo) : []),
    [branches, basket, choice.promo],
  )
  const order = useMemo(
    () => rated.map((_, i) => i).sort((a, b) => (rated[b]?.ratio ?? 9) - (rated[a]?.ratio ?? 9)),
    [rated],
  )

  /** The branches of the current view, and how far they reach. */
  const near = useMemo(() => {
    if (!branches) return { ids: [] as number[], km: 0 }
    const every = branches.all.map((_, i) => i)
    if (!town) return { ids: country ? every : every.filter((i) => branches.all[i]!.region === choice.region), km: 0 }
    for (const km of NEAR) {
      const ids = every.filter((i) => distance(branches.all[i]!, town) <= km)
      if (ids.filter((i) => rated[i]).length >= 5 || km === NEAR.at(-1)) return { ids, km }
    }
    return { ids: [], km: 0 }
  }, [branches, town, country, choice.region, rated])

  /** One branch per chain: the nearest to the town, or the cheapest when there is none. */
  const best = useMemo(() => {
    if (!branches) return []
    const here = near.ids.flatMap((i) => rated[i] ?? [])
    const away = town ? (i: number) => distance(branches.all[i]!, town) : undefined
    return byChain(here, (i) => branches.all[i]!.shop, away)
  }, [branches, near, rated, town])
  /** What the branches of this view ask, counting only those that list the whole basket. */
  const asked = useMemo(
    () => near.ids.flatMap((i) => (rated[i]?.complete ? [rated[i]!.total] : [])).sort((a, b) => a - b),
    [near, rated],
  )
  /** The colours go over what nearly all the country asks, so a dot keeps its colour in every view. */
  const { range, middle } = useMemo(() => {
    const all = rated.flatMap((r) => r ?? [])
    const ratios = all.map((r) => r.ratio).sort((a, b) => a - b)
    const one = all.find((r) => r.ratio > 0)
    return {
      range: { cheap: quantile(ratios, 0.04), dear: quantile(ratios, 0.96) },
      middle: one ? one.total / one.ratio : 0,
    }
  }, [rated])

  const target = useMemo(() => {
    if (!branches || !size.width) return null
    if (country && !town) return fit(COUNTRY, size)
    return fit(near.ids.length ? near.ids.map((i) => branches.all[i]!) : COUNTRY, size)
  }, [branches, near, country, town, size])

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx || !target || !branches) return
    const ratio = Math.min(devicePixelRatio, 2)
    canvas.current!.width = Math.round(size.width * ratio)
    canvas.current!.height = Math.round(size.height * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    const from = seen.current ?? target
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || from === target
    const began = performance.now()
    let frame = 0
    const paint = (now: number) => {
      const k = still ? 1 : Math.min(1, Math.max(0, (now - began) / FLIGHT))
      const view = between(from, target, 1 - (1 - k) ** 3)
      seen.current = view
      draw(ctx, { view, size, land, branches: branches.all, rated, range, order, towns, picked })
      if (k < 1) frame = requestAnimationFrame(paint)
    }
    paint(began)
    document.fonts.ready.then(() => still && paint(began + FLIGHT))
    return () => cancelAnimationFrame(frame)
  }, [target, branches, land, rated, range, order, towns, picked, size])

  const point = (e: React.PointerEvent) => {
    if (!branches || !seen.current) return
    const box = canvas.current!.getBoundingClientRect()
    const [px, py] = [e.clientX - box.left, e.clientY - box.top]
    let found: number | null = null
    let nearest = e.pointerType === 'mouse' ? 14 : 26
    for (const [i, b] of branches.all.entries()) {
      const [x, y] = project(seen.current, size, b.lat, b.lng)
      const d = Math.hypot(x - px, y - py)
      if (d < nearest) [found, nearest] = [i, d]
    }
    if (found !== picked) setPicked(found)
  }

  const search = (value: string) => {
    setText(value)
    const found = towns.find((x) => plain(x.name) === plain(value))
    setPicked(null)
    onTown(found?.name ?? null)
  }
  const unknown = text.trim().length > 2 && !towns.some((x) => plain(x.name).includes(plain(text)))
  const tip = picked !== null && branches ? branches.all[picked] : null
  const tipAt = tip && seen.current ? project(seen.current, size, tip.lat, tip.lng) : null
  const tipRate = picked === null ? null : rated[picked]
  const title = town
    ? t.bestNear(town.name, w.count(near.km))
    : country
      ? t.bestAll
      : t.bestIn(regionName)

  return (
    <section className="places" aria-labelledby={`${id}t`} ref={section}>
      <div className="intro">
        <h2 id={`${id}t`}>{t.whereTitle}</h2>
        {branches ? <p>{t.where(w.count(rated.filter(Boolean).length), w.day(index.updated))}</p> : null}
        <ul className="scale" aria-label={t.scale}>
          {middle ? (
            <li className="ramp">
              <span>{t.orLess(w.money(round(range.cheap * middle)))}</span>
              <i aria-hidden="true" />
              <span>{t.orMore(w.money(round(range.dear * middle)))}</span>
            </li>
          ) : null}
          <li className="hollow">{t.unlisted}</li>
        </ul>
      </div>
      <div className="chart">
        <canvas
          ref={canvas}
          role="img"
          aria-label={t.mapLabel}
          onPointerMove={(e) => e.pointerType === 'mouse' && point(e)}
          onPointerDown={point}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}
        />
        {tip && tipAt ? (
          <p
            className={tipAt[0] > size.width / 2 ? 'tip left' : 'tip'}
            style={{ left: tipAt[0], top: Math.min(Math.max(tipAt[1], 46), size.height - 46) }}
          >
            <b>{tip.shop}</b> {tipRate ? w.money(tipRate.total) : t.unlisted}
            {tipRate && !tipRate.complete ? ` (${t.estimated(tipRate.listed, basket.size)})` : ''}
            <br />
            {tip.address ? `${tip.address}, ` : ''}
            {tip.town}
          </p>
        ) : null}
        <button type="button" className="zoom" onClick={() => (onTown(null), setText(''), setCountry(!country || !!town))}>
          {country && !town ? t.backTo(regionName) : t.wholeCountry}
        </button>
      </div>
      <div className="best">
        <label>
          <span>{t.town}</span>
          <input
            type="search"
            list={`${id}towns`}
            placeholder={t.townHint}
            value={text}
            aria-describedby={unknown ? `${id}no` : undefined}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <datalist id={`${id}towns`}>
          {[...towns]
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((x) => (
              <option key={x.name} value={x.name} aria-label={x.name} />
            ))}
        </datalist>
        {unknown ? <p id={`${id}no`}>{t.unknownTown}</p> : null}
        {failed ? <p role="alert">{t.failed}</p> : null}
        {unknown ? null : !basket.size ? (
          <p>{t.mapEmpty}</p>
        ) : best.length ? (
          <>
            <h3>{title}</h3>
            <ol>
              {best.slice(0, LISTED).map((r) => {
                const b = branches!.all[r.branch]!
                return (
                  <li key={r.branch} onPointerEnter={() => setPicked(r.branch)} onPointerLeave={() => setPicked(null)}>
                    <b>{b.shop}</b>
                    <span className="v">
                      {r.complete ? '' : '≈'}
                      {w.money(r.total)}
                    </span>
                    <span className="a">
                      {b.address ? `${b.address}, ` : ''}
                      {b.town}
                      {town ? `, ${t.km(w.decimal(distance(b, town)))}` : ''}
                      {b.day === index.updated ? '' : `. ${t.pricesOf(w.day(b.day))}`}
                      {r.complete ? null : <em>{t.estimated(r.listed, basket.size)}</em>}
                    </span>
                    <span className="c">
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${b.lat}&mlon=${b.lng}#map=17/${b.lat}/${b.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${t.onMap}: ${b.address}, ${b.town}`}
                      >
                        {t.onMap}
                      </a>
                    </span>
                  </li>
                )
              })}
            </ol>
            {asked.length >= MANY ? (
              <p>
                {t.most(w.count(asked.length), w.money(quantile(asked, 0.1)), w.money(quantile(asked, 0.9)))}{' '}
                {t.extremes(w.money(asked[0]!), w.money(asked.at(-1)!))}
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  )
}
