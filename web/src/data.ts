/** The files of `public/data`, written by `ticket export`. Their contracts are in `contracts/`. */

export type Aisle = 'pantry' | 'fresh' | 'sweets' | 'drinks' | 'cleaning' | 'care'
export interface Product {
  code: string
  es: string
  en: string
  size: string
  aisle: Aisle
  /** The short name a till prints. */
  line: string
  /** Units in the basket the page opens with. */
  start: number
}
export interface Index {
  updated: string
  days_saved: number
  prices_read: number
  months: { month: string; day: string }[]
  regions: { id: string; file: string; es: string; en: string }[]
  products: Product[]
}
export interface Shop {
  id: string
  name: string
  branches: number
  /** The day each month's prices were reported, or null if the shop did not report. */
  days: (string | null)[]
  regular: (number | null)[][]
  /** Only the products that were cheaper that day when buying one unit. */
  promo: Record<string, number>[]
}
export interface Region {
  region: string
  shops: Shop[]
}
export interface Evidence {
  since: string
  until: string
  price_gap: number
  goods_within_10: number
  three_months: { ours: number; everything_rises_alike: number; it_repeats: number }
  whole_index: { ours: number; repeat: number }
  goods: { es: string; en: string; ours: number; official: number; gap: number }[]
  forecast: { month: string; es: string; en: string; price: number; change: number }[]
}
export interface Branch {
  shop: string
  town: string
  region: string
  lat: number
  lng: number
  address: string
}
export interface Branches {
  all: Branch[]
  /** Prices, branch by branch: `prices[kind][branch * products + product]`. Zero means not listed. */
  prices: { regular: Uint16Array; promo: Uint16Array }
  products: number
  misplaced: number
}
export type Ring = [number, number][]

const at = (name: string) => new URL(`data/${name}`, document.baseURI)

async function read<T>(name: string): Promise<T> {
  const answer = await fetch(at(name))
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`)
  return (await answer.json()) as T
}

export const readIndex = () => read<Index>('index.json')
export const readRegion = (file: string) => read<Region>(`${file}.json`)
export const readEvidence = () => read<Evidence>('evidence.json')
export const readOutline = () => read<Ring[]>('outline.json')

interface BranchFile {
  shops: string[]
  towns: string[]
  regions: string[]
  misplaced: number
  branches: [number, number, number, number, number, string][]
}

export async function readBranches(products: number): Promise<Branches> {
  const [file, answer] = await Promise.all([read<BranchFile>('branches.json'), fetch(at('branches.bin'))])
  if (!answer.ok) throw new Error(`branches.bin: ${answer.status}`)
  return joinBranches(file, await answer.arrayBuffer(), products)
}

export function joinBranches(file: BranchFile, bytes: ArrayBuffer, products: number): Branches {
  const cells = file.branches.length * products
  if (bytes.byteLength !== cells * 4) throw new Error('branches.bin does not match branches.json')
  const view = new DataView(bytes)
  const table = (from: number) => Uint16Array.from({ length: cells }, (_, i) => view.getUint16((from + i) * 2, true))
  return {
    all: file.branches.map(([shop, town, region, lat, lng, address]) => ({
      shop: file.shops[shop] ?? '',
      town: file.towns[town] ?? '',
      region: file.regions[region] ?? '',
      lat,
      lng,
      address,
    })),
    prices: { regular: table(0), promo: table(cells) },
    products,
    misplaced: file.misplaced,
  }
}
