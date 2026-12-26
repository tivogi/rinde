/** The bars of the code of a product, as an SVG path of one unit of height: EAN-13, UPC-A or EAN-8. */

const LEFT = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const SETS = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']
const turned = (s: string) => [...s].map((c) => (c === '1' ? '0' : '1')).join('')
const backwards = (s: string) => [...s].reverse().join('')
const right = (digits: number[]) => digits.map((d) => turned(LEFT[d]!)).join('')

/** A UPC-A is an EAN-13 whose first digit is zero. */
const whole = (code: string) => (code.length === 12 ? `0${code}` : code)

export function modules(code: string): string {
  const digit = [...whole(code)].map(Number)
  if (/^\d{8}$/.test(code)) {
    return `101${digit.slice(0, 4).map((d) => LEFT[d]!).join('')}01010${right(digit.slice(4))}101`
  }
  if (!/^\d{12,13}$/.test(code)) throw new Error(`Not the code of a product: ${code}`)
  const set = SETS[digit[0]!]!
  const left = digit.slice(1, 7).map((d, i) => (set[i] === 'L' ? LEFT[d]! : backwards(turned(LEFT[d]!))))
  return `101${left.join('')}01010${right(digit.slice(7))}101`
}

/** The path, and how many modules wide it is. */
export function bars(code: string): { path: string; width: number } {
  const all = modules(code)
  return {
    path: [...all.matchAll(/1+/g)].map((m) => `M${m.index} 0h${m[0].length}v1h-${m[0].length}z`).join(''),
    width: all.length,
  }
}

/** The last digit follows from the others, which weigh three and one in turns, from the right. */
export function valid(code: string): boolean {
  const sum = [...code].reverse().reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0)
  return /^(\d{8}|\d{12,13})$/.test(code) && sum % 10 === 0
}
