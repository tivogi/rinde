/** The bars of an EAN-13 code, 95 modules wide, as an SVG path of one unit of height. */

const LEFT = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const SETS = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
const turned = (s: string) => [...s].map((c) => (c === '1' ? '0' : '1')).join('')
const backwards = (s: string) => [...s].reverse().join('')

export function modules(code: string): string {
  if (!/^\d{13}$/.test(code)) throw new Error(`Not an EAN-13: ${code}`)
  const digit = [...code].map(Number)
  const set = SETS[digit[0]!]!
  const left = digit.slice(1, 7).map((d, i) => (set[i] === 'L' ? LEFT[d]! : backwards(turned(LEFT[d]!))))
  const right = digit.slice(7).map((d) => turned(LEFT[d]!))
  return `101${left.join('')}01010${right.join('')}101`
}

export function bars(code: string): string {
  return [...modules(code).matchAll(/1+/g)].map((m) => `M${m.index} 0h${m[0].length}v1h-${m[0].length}z`).join('')
}

/** The last digit follows from the other twelve. */
export function valid(code: string): boolean {
  const sum = [...code].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0)
  return /^\d{13}$/.test(code) && sum % 10 === 0
}
