/**
 * Pictures of the page at some sizes, to look at them: node e2e/look.ts http://localhost:5191 1440x900,390x844@200 "?l=es&still"
 * "@200" doubles the letters, as somebody with poor sight would. A fourth argument picks the parts.
 */
import { chromium } from 'playwright-core'

const [, , site = 'http://localhost:5191', sizes = '1440x900', query = '?l=es&still', only = '', name = ''] = process.argv
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--disable-gpu'] })
await Promise.all(
  sizes.split(',').map(async (s) => {
    const [size = '', zoom] = s.split('@')
    const [width = 1440, height = 900] = size.split('x').map(Number)
    const page = await browser.newPage({ viewport: { width, height } })
    if (zoom) {
      const session = await page.context().newCDPSession(page)
      await session.send('Page.setFontSizes', { fontSizes: { standard: (16 * Number(zoom)) / 100, fixed: 26 } })
    }
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(s, m.text()))
    page.on('pageerror', (e) => console.log(s, e.message))
    await page.goto(site + '/' + query)
    await page.waitForSelector('.strips, .rail.bare')
    await page.waitForTimeout(900)
    const file = (part: string) => `e2e/out/${name}${s.replace('@', '-at-')}-${part}.png`
    await page.screenshot({ path: file('top') })
    for (const part of (only || 'build,places,proof,fine').split(',').filter((p) => p !== 'top')) {
      await page.evaluate((c) => document.querySelector(`.${c}`)!.scrollIntoView(), part)
      await page.waitForTimeout(part === 'places' ? 1800 : 400)
      await page.screenshot({ path: file(part) })
    }
    const [wide, tall] = await page.evaluate(() => {
      const all = document.documentElement
      return [all.scrollWidth - innerWidth, all.scrollHeight]
    })
    console.log(s, `${tall} px tall`, wide > 0 ? `and ${wide} px too wide` : '')
  }),
)
await browser.close()
