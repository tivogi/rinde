import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { distance, rate } from './basket.ts'
import { type Branches, type Index, readBranches, readOutline, type Ring } from './data.ts'
import { between, draw, fit, project, type Size, type View } from './map.ts'
import type { Choice } from './state.ts'
import type { Words, Writer } from './words.ts'

interface Props {
  index: Index
  choice: Choice
  regionName: string
  t: Words
  w: Writer
}

const FLIGHT = 700
const LISTED = 6
const NEAR = [3, 8, 20, 60, 150]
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

export function MapSection({ index, choice, regionName, t, w }: Props) {
  const section = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const seen = useRef<View | null>(null)
  const id = useId()
  const [branches, setBranches] = useState<Branches | null>(null)
  const [land, setLand] = useState<Ring[]>([])
  const [failed, setFailed] = useState(false)
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })
  const [text, setText] = useState('')
  const [town, setTown] = useState<Town | null>(null)
  const [country, setCountry] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)

  /** The map weighs more than the rest of the page, so it loads when it comes near. */
  useEffect(() => {
    const load = () => {
      Promise.all([readBranches(index.products.length), readOutline()]).then(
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
  }, [index])

  useEffect(() => {
    const watch = new ResizeObserver(([e]) => {
      if (e) setSize({ width: e.contentRect.width, height: e.contentRect.height })
    })
    watch.observe(canvas.current!)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    setTown(null)
    setText('')
    setCountry(false)
    setPicked(null)
  }, [choice.region])

  const towns = useMemo(() => (branches ? townsOf(branches) : []), [branches])
  const rated = useMemo(
    () => (branches ? rate(branches, choice.basket, choice.promo) : []),
    [branches, choice.basket, choice.promo],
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

  const best = useMemo(
    () => near.ids.flatMap((i) => rated[i] ?? []).sort((a, b) => a.total - b.total || a.branch - b.branch),
    [near, rated],
  )
  const spread =
    best.length > 9 ? (best[Math.floor(best.length * 0.9)]!.ratio / best[Math.floor(best.length * 0.1)]!.ratio - 1) * 100 : 0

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
      draw(ctx, { view, size, land, branches: branches.all, rated, order, towns, picked })
      if (k < 1) frame = requestAnimationFrame(paint)
    }
    paint(began)
    document.fonts.ready.then(() => still && paint(began + FLIGHT))
    return () => cancelAnimationFrame(frame)
  }, [target, branches, land, rated, order, towns, picked, size])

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
    if (found) setTown(found)
    else if (!value.trim()) setTown(null)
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
            <br />
            {tip.address ? `${tip.address}, ` : ''}
            {tip.town}
          </p>
        ) : null}
        <div className="scale" aria-hidden="true">
          <span>{t.cheap}</span>
          <i />
          <span>{t.dear}</span>
        </div>
        <button type="button" className="zoom" onClick={() => (setTown(null), setText(''), setCountry(!country || !!town))}>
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
              <option key={x.name} value={x.name} />
            ))}
        </datalist>
        {unknown ? <p id={`${id}no`}>{t.unknownTown}</p> : null}
        {failed ? <p role="alert">{t.failed}</p> : null}
        {!choice.basket.size ? (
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
                    <span className="v">{w.money(r.total)}</span>
                    <span className="a">
                      {b.address ? `${b.address}, ` : ''}
                      {b.town}
                      {town ? `, ${t.km(w.decimal(distance(b, town)))}` : ''}
                      {r.listed < choice.basket.size ? `. ${t.estimated(r.listed, choice.basket.size)}` : ''}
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
            {spread >= 0.5 ? <p>{t.spread(w.percent(spread))}</p> : null}
          </>
        ) : null}
      </div>
    </section>
  )
}
