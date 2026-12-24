/** Projection, colours and drawing of the map. The React side only decides what to look at. */

import type { Rated } from './basket.ts'
import type { Branch, Ring } from './data.ts'

export interface View {
  lat: number
  lng: number
  /** Kilometres per pixel. */
  scale: number
}
export interface Size {
  width: number
  height: number
}

const KM = 111.2
const flat = (lat: number) => Math.cos((lat * Math.PI) / 180)

export function project(view: View, size: Size, lat: number, lng: number): [number, number] {
  return [
    size.width / 2 + ((lng - view.lng) * KM * flat(view.lat)) / view.scale,
    size.height / 2 - ((lat - view.lat) * KM) / view.scale,
  ]
}

/** The view that holds some points, with air around them. */
export function fit(points: { lat: number; lng: number }[], size: Size, smallest = 6): View {
  const lats = points.map((p) => p.lat)
  const lngs = points.map((p) => p.lng)
  const [south, north] = [Math.min(...lats), Math.max(...lats)]
  const [west, east] = [Math.min(...lngs), Math.max(...lngs)]
  const lat = (south + north) / 2
  const tall = Math.max((north - south) * KM, smallest)
  const wide = Math.max((east - west) * KM * flat(lat), smallest)
  return { lat, lng: (west + east) / 2, scale: Math.max(tall / (size.height - 70), wide / (size.width - 70)) }
}

/** Between two views. The scale changes evenly to the eye, so it goes by its logarithm. */
export function between(a: View, b: View, k: number): View {
  const scale = Math.exp(Math.log(a.scale) + (Math.log(b.scale) - Math.log(a.scale)) * k)
  const near = Math.abs(a.scale - b.scale) < 1e-9 ? k : (scale - a.scale) / (b.scale - a.scale)
  return { lat: a.lat + (b.lat - a.lat) * near, lng: a.lng + (b.lng - a.lng) * near, scale }
}

/** The prices at the two ends of the colours, over what the middle branch asks. */
export interface Range {
  cheap: number
  dear: number
}
/** Bright yellow is cheap, and dear sinks into the blue. */
const STOPS: [number, [number, number, number]][] = [
  [0, [255, 214, 10]],
  [0.5, [186, 196, 214]],
  [1, [96, 124, 200]],
]
export function colour(ratio: number, { cheap, dear }: Range): string {
  const k = Math.min(1, Math.max(0, (ratio - cheap) / Math.max(1e-6, dear - cheap)))
  const i = k < 0.5 ? 0 : 1
  const [a, from] = STOPS[i]!
  const [b, to] = STOPS[i + 1]!
  const mix = (k - a) / (b - a)
  return `rgb(${from.map((v, c) => Math.round(v + (to[c]! - v) * mix)).join(' ')})`
}

export const dot = (view: View) => Math.min(7, Math.max(2.1, 1.9 + 0.55 / Math.sqrt(view.scale)))

export interface Scene {
  view: View
  size: Size
  land: Ring[]
  branches: Branch[]
  rated: (Rated | null)[]
  range: Range
  /** Dear to cheap, so the cheap ones end on top. */
  order: number[]
  towns: { name: string; lat: number; lng: number; branches: number }[]
  picked: number | null
}

export function draw(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const { view, size, land, branches, rated, range, order, picked } = scene
  ctx.clearRect(0, 0, size.width, size.height)
  ctx.beginPath()
  for (const ring of land) {
    ring.forEach(([lng, lat], i) => {
      const [x, y] = project(view, size, lat, lng)
      if (i) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    })
    ctx.closePath()
  }
  ctx.fillStyle = '#1e409a'
  ctx.fill()
  ctx.strokeStyle = '#14307a'
  ctx.lineWidth = 1
  ctx.stroke()

  const r = dot(view)
  const inside = (x: number, y: number) => x > -9 && y > -9 && x < size.width + 9 && y < size.height + 9
  for (const i of order) {
    const b = branches[i]!
    const [x, y] = project(view, size, b.lat, b.lng)
    if (!inside(x, y)) continue
    const rate = rated[i]
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 7)
    if (rate) {
      ctx.fillStyle = colour(rate.ratio, range)
      ctx.fill()
      if (r > 3) {
        ctx.strokeStyle = '#14307a'
        ctx.lineWidth = 1
        ctx.stroke()
      }
    } else {
      ctx.strokeStyle = '#6f8ad0'
      ctx.lineWidth = 1
      ctx.stroke()
    }
  }
  if (view.scale < 1.2) names(ctx, scene)
  if (picked !== null) {
    const b = branches[picked]!
    const [x, y] = project(view, size, b.lat, b.lng)
    ctx.beginPath()
    ctx.arc(x, y, r + 5, 0, 7)
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 3
    ctx.stroke()
  }
}

/** Names of the towns with most branches, as long as they do not touch. */
function names(ctx: CanvasRenderingContext2D, { view, size, towns }: Scene): void {
  const taken: [number, number, number, number][] = []
  ctx.font = '650 13px "Archivo Variable", sans-serif'
  ctx.textAlign = 'center'
  ctx.lineJoin = 'round'
  for (const town of towns) {
    const [x, y] = project(view, size, town.lat, town.lng)
    const half = ctx.measureText(town.name).width / 2 + 8
    const box: [number, number, number, number] = [x - half, y - 24, x + half, y - 4]
    if (box[0] < 0 || box[2] > size.width || box[1] < 0 || box[3] > size.height) continue
    if (taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue
    taken.push(box)
    ctx.strokeStyle = '#14307a'
    ctx.lineWidth = 4
    ctx.strokeText(town.name, x, y - 9)
    ctx.fillStyle = '#fff'
    ctx.fillText(town.name, x, y - 9)
    if (taken.length > 26) return
  }
}
