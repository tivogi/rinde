/** The files of `public/data`, written by `ticket export`. Their contracts are in `contracts/`. */

import { type Row, readBranchPrices, readMonths } from './pack.ts'

export const AISLES = [
  'pantry', 'fresh', 'frozen', 'sweets', 'drinks', 'alcohol', 'cleaning', 'care', 'baby', 'pets', 'home',
] as const
export type Aisle = (typeof AISLES)[number]
export interface Product {
  code: string
  es: string
  /** Without it, the product keeps the name that its pack has in Spanish. */
  en?: string
  size: string
  aisle: Aisle
  /** The short name a till prints. */
  line: string
  /** Units in the basket the page opens with. */
  start: number
  /** Its place in `Catalogue.types`. Known when the whole catalogue is here. */
  type?: number
  /** One bit for each region where at least two companies list it. */
  regions?: number
  /** How many supermarkets list it, in the region where most do. */
  shops?: number
}
/** What a product is: rice, shampoo, dog food. */
export interface Type {
  aisle: Aisle
  es: string
  en: string
}
export interface Index {
  updated: string
  days_saved: number
  prices_read: number
  months: { month: string; day: string }[]
  regions: { id: string; file: string; es: string; en: string }[]
  /** The products of the first load, written by hand. The rest are in `goods.json`. */
  products: Product[]
  whole: Whole
}
/** How large the whole catalogue is, and how its prices are split in files. */
export interface Whole {
  products: number
  /** Prices of every month, shop and region. */
  prices: number
  /** Products in each file of prices. */
  shard: number
  /** The files of prices carry the same number. If not, they are from another day. */
  stamp: number
}
/** The index and, after its first products, all the others. */
export interface Catalogue extends Index {
  /** Products that came with the page. */
  first: number
  /** Empty until the whole catalogue is here. */
  types: Type[]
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
  /** The products that came later, by their place in the catalogue. */
  more?: ReadonlyMap<number, Row>
}
export interface Region {
  region: string
  shops: Shop[]
  /** The products whose prices came later. Whatever is not here, nor in the first load, is still to come. */
  known?: ReadonlySet<number>
}
export interface Evidence {
  since: string
  until: string
  /** Median gap of one good in one month, in percent. */
  price_gap: number
  /** Share of those pairs within 10%, in percent. */
  within_10: number
  one_month: Misses
  /** The next two are over three months. */
  foods: Misses
  other_goods: Misses
  whole_index: { ours: number; repeat: number }
  goods: { es: string; en: string; ours: number; official: number; gap: number }[]
  forecast: {
    month: string
    written: string
    goods: { es: string; en: string; price: number; change: number }[]
  } | null
}
/** How far each way of guessing a change is from the official one, in points. */
interface Misses {
  ours: number
  everything_rises_alike: number
  it_repeats: number
}
export interface Branch {
  shop: string
  /** The day its prices are from. */
  day: string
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
  /** The products that came later: what each branch asks. */
  more?: ReadonlyMap<number, Row>
  misplaced: number
}
export type Ring = [number, number][]

async function ask(name: string): Promise<Response> {
  const answer = await fetch(new URL(`data/${name}`, document.baseURI))
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`)
  return answer
}
const read = async <T>(name: string) => (await (await ask(name)).json()) as T
/** The packed files come compressed, because a host only does it for text. */
const readBytes = async (name: string) => {
  const plain = (await ask(name)).body!.pipeThrough(new DecompressionStream('deflate'))
  return new Uint8Array(await new Response(plain).arrayBuffer())
}

export const readIndex = async (): Promise<Catalogue> => {
  const index = await read<Index>('index.json')
  return { ...index, first: index.products.length, types: [] }
}
export const readRegion = (file: string) => read<Region>(`${file}.json`)
export const readEvidence = () => read<Evidence>('evidence.json')
export const readOutline = () => read<Ring[]>('outline.json')

interface BranchFile {
  shops: string[]
  /** The day of the prices of each shop. */
  days: string[]
  towns: string[]
  regions: string[]
  misplaced: number
  branches: [number, number, number, number, number, string][]
}

export async function readBranches(products: number): Promise<Branches> {
  const [file, prices] = await Promise.all([read<BranchFile>('branches.json'), readBytes('branches.bin')])
  return joinBranches(file, prices.buffer, products)
}

export function joinBranches(file: BranchFile, bytes: ArrayBuffer, products: number): Branches {
  const cells = file.branches.length * products
  if (bytes.byteLength !== cells * 4) throw new Error('branches.bin does not match branches.json')
  const view = new DataView(bytes)
  const table = (from: number) => Uint16Array.from({ length: cells }, (_, i) => view.getUint16((from + i) * 2, true))
  return {
    all: file.branches.map(([shop, town, region, lat, lng, address]) => ({
      shop: file.shops[shop] ?? '',
      day: file.days[shop] ?? '',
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

export interface GoodsFile {
  stamp: number
  brands: string[]
  /** For each product of `index.json`: its type, its regions and its supermarkets. */
  first: [type: number, regions: number, shops: number][]
  /** What it is, its brand, its size, its regions and its supermarkets. */
  types: (Type & { goods: [code: string, what: string, brand: number, size: string, regions: number, shops: number][] })[]
}

/** The index with every product of the catalogue. Those of the first load keep their places. */
export function joinGoods(index: Catalogue, file: GoodsFile): Catalogue {
  if (file.stamp !== index.whole.stamp) throw new Error('goods.json is from another day')
  const first = index.products.slice(0, index.first).map((p, i) => {
    const [type, regions, shops] = file.first[i]!
    return { ...p, type, regions, shops }
  })
  const rest = file.types.flatMap(({ aisle, goods }, type) =>
    goods.map(([code, what, b, size, regions, shops]): Product => {
      const brand = file.brands[b] ?? ''
      const es = brand ? `${what} ${brand}` : what
      return { code, es, size, aisle, line: till(what, brand), start: 0, type, regions, shops }
    }),
  )
  return { ...index, products: [...first, ...rest], types: file.types.map(({ aisle, es, en }) => ({ aisle, es, en })) }
}

const LETTERS = 14
const capitals = (s: string) =>
  s
    .toUpperCase()
    .normalize('NFD')
    .replace(/(?!\u0303)\p{M}/gu, '')
    .normalize('NFC')
    .replace(/[^\p{L}\d. -]/gu, '')
/** What a till would print: the first word and the brand, without accents, cut where the paper ends. */
export function till(what: string, brand: string): string {
  const name = capitals(brand)
  if (!name) return capitals(what).slice(0, LETTERS).trim()
  const first = capitals(what).split(' ')[0]!
  return `${first.slice(0, Math.max(5, LETTERS - 1 - name.length))} ${name}`.slice(0, LETTERS).trim()
}

let goods: Promise<GoodsFile> | null = null
/** The whole catalogue. The file is asked for once, and again only if it failed. */
export async function readGoods(index: Catalogue): Promise<Catalogue> {
  if (index.types.length) return index
  goods ??= read<GoodsFile>('goods.json')
  try {
    return joinGoods(index, await goods)
  } catch (error) {
    goods = null
    throw error
  }
}

/** Prices that came after the page: for each product, a row for each shop, or one for all the branches. */
const shards = new Map<string, Promise<ReadonlyMap<number, unknown>>>()

function readShards<T>(
  index: Catalogue,
  folder: string,
  products: Iterable<number>,
  decode: (bytes: Uint8Array, goods: number) => T[],
): Promise<ReadonlyMap<number, T>[]> {
  const { shard, stamp } = index.whole
  const wanted = new Set([...products].filter((p) => p >= index.first).map((p) => Math.floor((p - index.first) / shard)))
  return Promise.all(
    [...wanted].map((n) => {
      const name = `${folder}/${String(n).padStart(3, '0')}.bin`
      const known = shards.get(name)
      if (known) return known as Promise<ReadonlyMap<number, T>>
      const start = index.first + n * shard
      const asked = readBytes(name).then((bytes) => {
        if (new DataView(bytes.buffer).getUint32(0, true) !== stamp) throw new Error(`${name} is from another day`)
        const goods = Math.min(shard, index.products.length - start)
        return new Map(decode(bytes.subarray(4), goods).map((row, i) => [start + i, row] as const))
      })
      shards.set(name, asked)
      asked.catch(() => shards.delete(name))
      return asked
    }),
  )
}

/** The files with the prices of these products in a region, for `joinPrices`. */
export const readPrices = (index: Catalogue, file: string, products: Iterable<number>) =>
  readShards(index, `prices/${file}`, products, (bytes, n) => readMonths(bytes, n, index.months.length))

/** Whether the prices of a product in this region are already here. */
export const isHere = (index: Catalogue, region: Region, product: number) =>
  product < index.first || (region.known?.has(product) ?? false)

/** The region, and in it the products of these files too. */
export function joinPrices(region: Region, found: ReadonlyMap<number, ReadonlyMap<number, Row>>[]): Region {
  const news = found.filter((shard) => ![...shard.keys()].every((p) => region.known?.has(p)))
  if (!news.length) return region
  return {
    ...region,
    known: new Set([...(region.known ?? []), ...news.flatMap((shard) => [...shard.keys()])]),
    shops: region.shops.map((shop, s) => {
      const more = new Map(shop.more)
      for (const shard of news)
        for (const [product, shops] of shard) {
          const row = shops.get(s)
          if (row) more.set(product, row)
        }
      return { ...shop, more }
    }),
  }
}

/** What every branch asks for these products. */
export const readBranchRows = async (index: Catalogue, branches: number, products: Iterable<number>) =>
  readShards(index, 'branches', products, (bytes, n) => readBranchPrices(bytes, n, branches))
