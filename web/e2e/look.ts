/** Pictures of the whole page at some sizes: node e2e/look.ts http://localhost:5191 1440x900,390x844 "?l=es&still" */
import { chromium } from 'playwright-core'

const [, , site = 'http://localhost:5191', sizes = '1440x900', query = '?l=es&still', only = ''] = process.argv
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
await Promise.all(
  sizes.split(',').map(async (s) => {
    const [width = 1440, height = 900] = s.split('x').map(Number)
    const page = await browser.newPage({ viewport: { width, height } })
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(s, m.text()))
    page.on('pageerror', (e) => console.log(s, e.message))
    await page.goto(site + '/' + query)
    await page.waitForSelector('.strips, .rail.bare')
    await page.waitForTimeout(900)
    await page.screenshot({ path: `e2e/out/${s}-top.png` })
    for (const part of (only || 'build,places,proof,fine').split(',')) {
      await page.locator(`.${part}`).scrollIntoViewIfNeeded()
      await page.evaluate((c) => document.querySelector(`.${c}`)!.scrollIntoView(), part)
      await page.waitForTimeout(part === 'places' ? 1800 : 400)
      await page.screenshot({ path: `e2e/out/${s}-${part}.png` })
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (wide > 0) console.log(s, `the page is ${wide} px too wide`)
  }),
)
await browser.close()
