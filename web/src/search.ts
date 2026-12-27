/** Finds products by what people type: without accents, with words cut short, and with a letter wrong. */

import type { Catalogue } from './data.ts'

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** «1,5 lt» and «1.5L» are the same, and so are «500 grs» and «500 g». */
const UNITS: Record<string, string> = { gr: 'g', grs: 'g', gramos: 'g', kilo: 'kg', kilos: 'kg', cc: 'ml', lt: 'l', lts: 'l', litro: 'l', litros: 'l' }
export const words = (text: string): string[] => lines([text])[0]!
/** The words of many texts. Cleaning them all at once takes half the time. */
function lines(texts: string[]): string[][] {
  const joined = plain(texts.join('\n'))
    .replace(/(\d)[.,](\d)/g, '$1.$2')
    .replace(/(\d) *(g|grs?|gramos|kg|kilos?|ml|cc|l|lts?|litros?)(?![a-z])/g, (_, n, unit) => `${n}${UNITS[unit] ?? unit}`)
  return joined.split('\n').map((line) => {
    const found = line.match(/[\p{L}\d.%+&]+/gu) ?? []
    return found.map((w) => (w.includes('.') ? w.replace(/^\.+|\.+$/g, '') : w)).filter(Boolean)
  })
}

/** Letters to add, drop, change or swap to go from one word to the other, up to `most`. */
export function distance(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1
  let old: number[] = []
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      const change = row[j - 1]! + Number(a[i - 1] !== b[j - 1])
      let cost = Math.min(change, row[j]! + 1, next[j - 1]! + 1)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cost = Math.min(cost, old[j - 2]! + 1)
      next.push(cost)
    }
    if (Math.min(...next) > most) return most + 1
    old = row
    row = next
  }
  return row[b.length]!
}

/** One wrong letter in a word of four or more, and two in a long one. */
const slips = (word: string) => (/\d/.test(word) || word.length < 4 ? 0 : word.length < 8 ? 1 : 2)

/** How well a word of the catalogue answers what was typed: 0 is not at all. */
function match(typed: string, word: string): number {
  if (word === typed) return 10
  if (word.startsWith(typed)) return 8 - Math.min(2, (word.length - typed.length) / 4)
  return typed.length > 2 && word.includes(typed) ? 3 : 0
}
function nearly(typed: string, word: string): number {
  const most = slips(typed)
  if (!most || word.length < 3 || word[0] !== typed[0]) return 0
  const whole = distance(typed, word, most)
  if (whole <= most) return 3 - whole
  // Someone who is still typing: compared with the beginning of the word.
  return word.length > typed.length && distance(typed, word.slice(0, typed.length), 1) <= 1 ? 1 : 0
}

export type Find = (text: string) => { found: number[]; guessed: boolean }

/** What the name says counts more than the type of product, which is there for who writes another word for it. */
const NAME = 3
const TYPE = 1

/** Prepares the words of the catalogue once, so each letter typed only looks at the words and not at the products. */
export function finder(index: Catalogue): Find {
  const places = new Map<string, Map<number, number>>()
  const note = (word: string, product: number, weight: number) => {
    let known = places.get(word)
    if (!known) places.set(word, (known = new Map()))
    if ((known.get(product) ?? 0) < weight) known.set(product, weight)
  }
  const types = index.types.map((t) => words(`${t.es} ${t.en}`))
  lines(index.products.map((p) => `${p.es} ${p.en ?? ''} ${p.size}`)).forEach((line, i) => {
    line.forEach((word, at) => note(word, i, at ? NAME : NAME + 1))
    const type = index.products[i]!.type
    if (type !== undefined) for (const word of types[type]!) note(word, i, TYPE)
  })

  /** «cocacola» is two words of the catalogue. */
  const apart = (word: string): string[] => {
    for (let i = 3; i <= word.length - 3; i++) {
      const [a, b] = [word.slice(0, i), word.slice(i)]
      const [first, second] = [places.get(a), places.get(b)]
      if (first && second && [...first.keys()].some((p) => second.has(p))) return [a, b]
    }
    return [word]
  }
  const isWritten = (word: string) => [...places.keys()].some((known) => match(word, known))

  return (text) => {
    const code = text.replace(/\s/g, '')
    if (/^\d{8,14}$/.test(code)) {
      return { found: index.products.flatMap((p, i) => (p.code.includes(code) ? [i] : [])), guessed: false }
    }
    const all = words(text)
    const typed = (all.length > 1 ? all.filter((w) => w.length > 1 && !EMPTY.has(w)) : all).flatMap((w) =>
      w.length < 6 || isWritten(w) ? [w] : apart(w),
    )
    if (!typed.length) return { found: [], guessed: false }
    let guessed = false
    let scores: Map<number, number> | null = null
    for (const word of typed) {
      const found = new Map<number, number>()
      const look = (rule: (typed: string, word: string) => number) => {
        for (const [known, products] of places) {
          const good = rule(word, known)
          if (good) for (const [p, weight] of products) found.set(p, Math.max(found.get(p) ?? 0, good * weight))
        }
      }
      look(match)
      if (![...found.keys()].some((p) => !scores || scores.has(p))) {
        look(nearly)
        guessed ||= found.size > 0
      }
      if (scores)
        for (const [p, s] of found) {
          if (scores.has(p)) found.set(p, s + scores.get(p)!)
          else found.delete(p)
        }
      scores = found
    }
    const total = scores ?? new Map<number, number>()
    const rank = (p: number) => total.get(p)! + (index.products[p]!.shops ?? 5) * 0.8 + (p < index.first ? 2 : 0)
    return { found: [...total.keys()].sort((a, b) => rank(b) - rank(a) || a - b), guessed }
  }
}
const EMPTY = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'con', 'en', 'para', 'por', 'the', 'of', 'with', 'and'])
