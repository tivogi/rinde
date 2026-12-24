/**
 * The built page in a real browser: the sums against the published files, one scale for every receipt,
 * the cart, the map, both languages, and the promise that nothing is sent anywhere.
 * `npm run e2e`, after `npm run build`.
 */
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { type Browser, type BrowserContextOptions, chromium, type Page } from 'playwright-core'
import { preview } from 'vite'
import type { Index, Region } from '../src/data.ts'

const PORT = 5193
const HOME = `http://localhost:${PORT}/`
const load = <T,>(name: string) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8')) as T
const index = load<Index>('index')
const gba = load<Region>('gba')
const LAST = index.months.length - 1
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const digits = (s: string) => Number(s.replace(/[^\d]/g, ''))

interface Visit {
  page: Page
  asked: string[]
  errors: string[]
}
async function visit(browser: Browser, query = '?l=es&still', options: BrowserContextOptions = {}): Promise<Visit> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options })
  const page = await context.newPage()
  const asked: string[] = []
  const errors: string[] = []
  context.on('request', (r) => {
    if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith(HOME)) asked.push(r.url())
  })
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(HOME + query)
  await page.waitForSelector('.rail')
  return { page, asked, errors }
}
/** Until the type has loaded and nothing on the rail changes size any more. */
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  const sizes = () =>
    page.locator('.strip .ink').evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().height)).join())
  let before = ''
  for (let quiet = 0; quiet < 3; ) {
    await page.waitForTimeout(150)
    const now = await sizes()
    quiet = now === before ? quiet + 1 : 0
    before = now
  }
}
const strips = (page: Page) =>
  page.locator('.strip').evaluateAll((all) =>
    all.map((s) => ({
      shop: s.querySelector('.tag b')!.textContent!.replace('\u200b', ''),
      total: s.querySelector('.sum b')?.textContent ?? '0',
      height: s.querySelector('.ink')!.getBoundingClientRect().height,
      red: s.querySelector('.added') ? getComputedStyle(s.querySelector('.added')!).clipPath : '',
      lines: s.querySelectorAll('.ink:not(.added) .line').length,
    })),
  )

const checks: Record<string, (browser: Browser) => Promise<string>> = {
  async 'every total is the sum of the published prices'(browser) {
    const { page, asked, errors } = await visit(browser)
    await settled(page)
    const seen = await strips(page)
    assert.ok(seen.length >= 8)
    for (const s of seen) {
      const shop = gba.shops.find((x) => x.name === s.shop)!
      const sum = index.products.reduce((a, p, i) => a + p.start * (shop.regular[LAST]![i] ?? 0), 0)
      assert.equal(digits(s.total), sum, s.shop)
      assert.equal(s.lines, index.products.filter((p) => p.start).length)
    }
    const totals = seen.map((s) => digits(s.total))
    assert.deepEqual(totals, [...totals].sort((a, b) => a - b), 'cheapest first')
    assert.deepEqual([asked, errors], [[], []])
    return `${seen.length} supermarkets`
  },

  async 'one pixel is the same money in every receipt and every month'(browser) {
    const { page } = await visit(browser)
    const scales: number[] = []
    for (const month of ['2024-08', '2025-06', '2026-12']) {
      await page.goto(`${HOME}?l=es&m=${month}`)
      await page.waitForSelector('.strip')
      await settled(page)
      for (const s of await strips(page)) if (digits(s.total)) scales.push(digits(s.total) / s.height)
    }
    const [low, high] = [Math.min(...scales), Math.max(...scales)]
    assert.ok(high / low < 1.002, `${low} to ${high}`)
    return `${Math.round(low)} pesos a pixel in ${scales.length} receipts`
  },

  async 'the months play once and any key ends them'(browser) {
    const { page } = await visit(browser, '?l=es')
    const month = () => page.locator('.track input').getAttribute('aria-valuetext')
    await page.waitForTimeout(900)
    assert.notEqual(await month(), 'diciembre de 2026')
    await page.keyboard.press('Shift')
    await page.waitForTimeout(60)
    assert.equal(await month(), 'diciembre de 2026')
    await page.waitForTimeout(500)
    assert.equal(await month(), 'diciembre de 2026')
    await page.locator('.track input').focus()
    await page.keyboard.press('ArrowLeft')
    assert.equal(await month(), 'noviembre de 2026')
    assert.match(page.url(), /m=2026-11/)
    await page.keyboard.press('Home')
    assert.match(await page.locator('.say').innerText(), /^En agosto de 2024/)
    const calm = await visit(browser, '?l=es', { reducedMotion: 'reduce' })
    assert.equal(await calm.page.locator('.track input').getAttribute('aria-valuetext'), 'diciembre de 2026')
    return 'ok'
  },

  async 'the cart fills, empties, and travels in the address'(browser) {
    const { page, errors } = await visit(browser)
    await page.getByRole('searchbox', { name: 'Buscar un producto' }).fill('fideos')
    const card = page.locator('.card').first()
    const name = (await card.locator('.n').innerText()).replace(/\s+/g, ' ')
    await card.locator('.pick').click()
    await card.getByRole('button', { name: /Uno más/ }).click()
    assert.equal(await card.locator('output').innerText(), '2')
    assert.ok((await page.locator('.ticket').innerText()).replace(/\s+/g, ' ').includes(name))
    const address = page.url()
    const other = await browser.newPage()
    await other.goto(address)
    await other.waitForSelector('.ticket li')
    assert.equal(await other.locator('.ticket').innerText(), await page.locator('.ticket').innerText())
    await page.goto(`${HOME}?l=es&b=`)
    await page.getByRole('button', { name: 'Volver a la compra inicial' }).click()
    await page.waitForSelector('.strip')
    assert.equal(await page.locator('.ticket li').count(), index.products.filter((p) => p.start).length)
    assert.deepEqual(errors, [])
    return name
  },

  async 'the long receipt adds up, line by line'(browser) {
    const { page } = await visit(browser, '?l=es&still&s=9-2')
    const lines = await page.locator('.ticket li').evaluateAll((all) =>
      all.map((l) => [l.querySelector('.v')!.textContent!, l.querySelector('.r')?.textContent ?? '0'] as const),
    )
    const total = digits(await page.locator('.ticket .big span').last().innerText())
    assert.equal(lines.reduce((s, [v]) => s + digits(v), 0), total)
    const said = digits((await page.locator('.ticket .said').innerText()).split('más')[0]!)
    assert.equal(lines.reduce((s, [, r]) => s + digits(r) * (r.startsWith('−') ? -1 : 1), 0), said)
    return `$${total}, $${said} more`
  },

  async 'the map finds the cheapest near a town'(browser) {
    const { page, asked, errors } = await visit(browser)
    await page.locator('.places').scrollIntoViewIfNeeded()
    await page.waitForSelector('.best li')
    const totals = async () => (await page.locator('.best li .v').allInnerTexts()).map(digits)
    const all = await totals()
    assert.deepEqual(all, [...all].sort((a, b) => a - b))
    await page.getByRole('combobox', { name: 'Tu localidad o barrio' }).fill('moron')
    await page.getByRole('heading', { name: /km de Morón/ }).waitFor()
    assert.ok((await page.locator('.best li').count()) >= 3)
    await page.getByRole('combobox', { name: 'Tu localidad o barrio' }).fill('Narnia')
    await page.getByText('No hay sucursales con ese nombre').waitFor()
    await page.waitForTimeout(900)
    const box = (await page.locator('.chart canvas').boundingBox())!
    let tip = ''
    for (let x = 0.3; x < 0.8 && !tip; x += 0.02) {
      await page.mouse.move(box.x + box.width * x, box.y + box.height * 0.5)
      if (await page.locator('.tip').count()) tip = await page.locator('.tip').innerText()
    }
    assert.match(tip, /\$/)
    assert.deepEqual([asked, errors], [[], []])
    return tip.replace(/\s+/g, ' ')
  },

  async 'without the files, the page says so and tries again'(browser) {
    const page = await browser.newPage()
    let broken = true
    await page.route('**/index.json', (r) => (broken ? r.abort() : r.continue()))
    await page.goto(`${HOME}?l=en`)
    await page.getByText('The prices did not load').waitFor()
    broken = false
    await page.getByRole('button', { name: 'Try again' }).click()
    await page.waitForSelector('.strip')
    return 'recovered'
  },

  async 'an accessibility review finds nothing, in both languages'(browser) {
    const found: string[] = []
    for (const [l, width] of [['es', 1440], ['en', 390]] as const) {
      const { page } = await visit(browser, `?l=${l}&still`, { viewport: { width, height: 900 }, reducedMotion: 'reduce' })
      await page.locator('.places').scrollIntoViewIfNeeded()
      await page.waitForSelector('.best li')
      await page.evaluate(axe)
      const result = await page.evaluate(() =>
        (window as unknown as { axe: { run: () => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }> } }).axe.run(),
      )
      for (const v of result.violations) found.push(`${l} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 110)).join(' | ')}`)
    }
    assert.deepEqual(found, [])
    return 'axe, 0 violations'
  },

  async 'nothing overflows, in every region and on seven screens'(browser) {
    const sizes = [[1440, 900], [1920, 1080], [1024, 768], [768, 1024], [390, 844], [320, 568], [844, 390]] as const
    const wrong: string[] = []
    await Promise.all(
      sizes.map(async ([width, height], i) => {
        for (const l of ['es', 'en']) {
          for (const r of index.regions.filter((_, k) => k === 0 || k === 1 + (i % 5))) {
            const { page } = await visit(browser, `?l=${l}&r=${r.file}&still&s=x`, { viewport: { width, height } })
            await page.waitForSelector('.strip')
            await page.locator('.proof').scrollIntoViewIfNeeded()
            await settled(page)
            const found = await page.evaluate(() => {
              const out: string[] = []
              if (document.documentElement.scrollWidth > innerWidth) out.push('the page is too wide')
              for (const box of document.querySelectorAll('.card .p, .card .n, .tag b, .strip .sum b, .ticket .v, .where p')) {
                const holder = box.closest('.card, .strip, .ticket, .where')!.getBoundingClientRect()
                const range = document.createRange()
                range.selectNodeContents(box)
                if (getComputedStyle(box).overflowX === 'hidden') continue
                if (range.getBoundingClientRect().right > holder.right + 4) out.push(`${box.className || box.tagName}: ${box.textContent}`)
              }
              return out.slice(0, 4)
            })
            wrong.push(...found.map((f) => `${width}x${height} ${l} ${r.file} ${f}`))
            await page.context().close()
          }
        }
      }),
    )
    assert.deepEqual(wrong, [])
    return `${sizes.length} screens`
  },
}

const only = process.argv[2]
const server = await preview({
  root: new URL('..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'),
  preview: { port: PORT, strictPort: true },
})
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
const failed = (
  await Promise.all(
    Object.entries(checks)
      .filter(([name]) => !only || name.includes(only))
      .map(async ([name, check]) => {
        try {
          console.log(`ok   ${name}: ${await check(browser)}`)
          return false
        } catch (error) {
          console.log(`FAIL ${name}\n${error instanceof Error ? error.message : error}`)
          return true
        }
      }),
  )
).filter(Boolean).length
await browser.close()
await server.close()
process.exit(failed ? 1 : 0)
