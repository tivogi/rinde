import { describe, expect, it } from 'vitest'
import { readBranchPrices, readMonths } from '../src/pack.ts'

/** Written by `warehouse/tests/test_pack.py`, which checks that it still writes the same bytes. */
const MONTHS = 'BQDSDwonAB2mlrECkaEPAJuWsQIA'
const BRANCHES = 'AgADwSUBKL4B'
const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

describe('the compact files', () => {
  it('reads what the warehouse writes, month by month', () => {
    const [one, two] = readMonths(bytes(MONTHS), 2, 4)
    expect([...one!.keys()]).toEqual([0, 2])
    expect([...one!.get(0)!.regular]).toEqual([0, 500, 490, 0])
    expect([...one!.get(0)!.promo]).toEqual([0, 490, 490, 0])
    expect([...one!.get(2)!.regular]).toEqual([7, 1_250_000, 0, 9])
    expect([...one!.get(2)!.promo]).toEqual([7, 999_999, 0, 9])
    expect(two!.size).toBe(0)
  })
  it('reads the prices of the branches, in runs', () => {
    const [one] = readBranchPrices(bytes(BRANCHES), 1, 6)
    expect([...one!.regular]).toEqual([0, 0, 1200, 1200, 1200, 1190])
    expect([...one!.promo]).toEqual([0, 0, 1200, 1200, 1200, 1000])
  })
  it('refuses a file that is too short or too long', () => {
    expect(() => readMonths(bytes(MONTHS).slice(0, 5), 2, 4)).toThrow()
    expect(() => readMonths(bytes(MONTHS), 1, 4)).toThrow()
    expect(() => readBranchPrices(bytes(BRANCHES), 1, 5)).toThrow()
  })
})
