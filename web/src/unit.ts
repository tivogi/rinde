/** The size of a pack, to compare prices by kilo, by litre or each. */

export type Unit = 'kg' | 'l' | 'u'

export function content(size: string): { amount: number; unit: Unit } {
  const [, number = '1', word = ''] = /^([\d,.]+)\s*(\S+)/.exec(size) ?? []
  const amount = Number(number.replace(',', '.'))
  if (word === 'g') return { amount: amount / 1000, unit: 'kg' }
  if (word === 'ml') return { amount: amount / 1000, unit: 'l' }
  if (word === 'kg') return { amount, unit: 'kg' }
  if (word === 'L') return { amount, unit: 'l' }
  return { amount, unit: 'u' }
}
