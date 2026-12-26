/**
 * The built page in a real browser: the sums against the published files, one scale for every receipt,
 * the cart, the map, both languages, and the promise that nothing is sent anywhere.
 * `npm run e2e`, after `npm run build`. PORT and DIST change where it looks; a word runs only the checks that have it.
 */
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { inflateSync } from 'node:zlib'
import { type Browser, type BrowserContextOptions, chromium, type Page } from 'playwright-core'
import { preview } from 'vite'
import { compare, gaps } from '../src/basket.ts'
import { type Catalogue, type GoodsFile, type Index, joinGoods, joinPrices, type Region } from '../src/data.ts'
import { readBranchPrices, readMonths } from '../src/pack.ts'

const PORT = Number(process.env.PORT ?? 5193)
const HOME = `http://localhost:${PORT}/`
const load = <T,>(name: string) =>
  JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8')) as T
const index = load<Index>('index')
const whole = joinGoods({ ...index, first: index.products.length, types: [] } as Catalogue, load<GoodsFile>('goods'))
const bytes = (name: string) => new Uint8Array(inflateSync(readFileSync(new URL(`../public/data/${name}.bin`, import.meta.url)))).subarray(4)
/** Where a product is: its file, its place in it and how many products that file has. */
const shelf = (p: number) => {
  const { first, products, whole: { shard } } = whole
  const file = Math.floor((p - first) / shard)
  return { file: String(file).padStart(3, '0'), start: first + file * shard, size: Math.min(shard, products.length - first - file * shard) }
}
/** A region with the published prices of some products, read without the browser. */
function region(file: string, products: number[]): Region {
  const files = new Map(products.filter((p) => p >= whole.first).map((p) => [shelf(p).file, shelf(p)]))
  const rows = [...files.values()].map(({ file: name, start, size }) =>
    new Map(readMonths(bytes(`prices/${file}/${name}`), size, index.months.length).map((r, i) => [start + i, r] as const)),
  )
  return joinPrices(load<Region>(file), rows)
}
/** Numbers that look random and are the same every time. */
const dice = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) % 2147483648
  return seed / 2147483648
}
const address = (basket: Map<number, number>) =>
  [...basket].map(([p, n]) => whole.products[p]!.code + (n > 1 ? `x${n}` : '')).join('_')
const gba = load<Region>('gba')
const LAST = index.months.length - 1
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const digits = (s: string) => Number(s.replace(/[^\d]/g, ''))
const pesos = (n: number) => `$${new Intl.NumberFormat('es-AR').format(n)}`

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
    page.locator('.strip .paper').evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().height)).join())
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
      height: s.querySelector('.paper')!.getBoundingClientRect().height,
      white: [...s.querySelectorAll('.was .line span:last-child')].map((e) => e.textContent!),
      red: [...s.querySelectorAll('.added .line span:last-child')].map((e) => e.textContent!),
      rose: s.querySelector('.sum .up')?.textContent ?? null,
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
      // White and red are the parts of that total, product by product.
      assert.equal([...s.white, ...s.red].reduce((a, v) => a + digits(v), 0), sum, `the parts of ${s.shop}`)
    }
    // The sentence compares the same supermarkets on both dates: those that already had prices.
    const both = seen.filter((s) => s.rose).map((s) => digits(s.total))
    const said = await page.locator('.say').innerText()
    assert.ok(said.includes(`de ${pesos(Math.min(...both))} a ${pesos(Math.max(...both))}`), said)
    for (const s of seen.filter((x) => !x.rose)) assert.ok((await page.locator('.late').innerText()).includes(s.shop))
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

  async 'every mark of the road answers with its own month'(browser) {
    let marks = 0
    for (const [width, height] of [[1440, 900], [768, 1024], [390, 844]] as const) {
      const { page } = await visit(browser, '?l=es&still', { viewport: { width, height } })
      await settled(page)
      const road = (await page.locator('.track').boundingBox())!
      const ticks = await page.locator('.tick').evaluateAll((all) => all.map((e) => e.getBoundingClientRect().x + 1))
      const top = (await page.locator('.rail').boundingBox())!.y
      for (const [i, x] of ticks.entries()) {
        const month = `${width}: ${index.months[i]!.month}`
        await page.mouse.click(x, road.y + road.height / 2)
        assert.equal(await page.locator('.track input').inputValue(), `${i}`, month)
        assert.equal((await page.locator('.rail').boundingBox())!.y, top, `${month} makes the receipts jump`)
        marks++
      }
    }
    return `${marks} marks`
  },

  async 'the cart is in view with the receipts, and never over them on a low screen'(browser) {
    for (const [width, height] of [[1440, 900], [1366, 768], [768, 1024], [390, 844]] as const) {
      const { page } = await visit(browser, '?l=es&still', { viewport: { width, height } })
      const week = (await page.locator('.week').boundingBox())!
      assert.ok(Math.abs(week.y + week.height - height) < 1, `${width}x${height}`)
    }
    for (const [width, height] of [[640, 400], [667, 375], [740, 360], [844, 390]] as const) {
      const { page } = await visit(browser, '?l=es&still', { viewport: { width, height } })
      await settled(page)
      const week = (await page.locator('.week').boundingBox())!
      const sums = await page
        .locator('.strip .sum')
        .evaluateAll((all) => Math.max(...all.map((e) => e.getBoundingClientRect().bottom)))
      assert.ok(week.y >= sums, `${width}x${height}: ${week.y} against ${sums}`)
    }
    return '8 screens'
  },

  async 'the cart fills, empties, and travels in the address'(browser) {
    const { page, errors } = await visit(browser)
    await page.getByRole('searchbox', { name: 'Buscar un producto' }).fill('fideos')
    // The first answer has only the products of the first load. The order changes when the rest arrive.
    await page.locator('.answer').filter({ hasText: /\d/ }).filter({ hasNotText: 'Buscando' }).waitFor()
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

  async 'the first load is small, and the whole catalogue waits for the search'(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const files: string[] = []
    page.on('response', (r) => files.push(new URL(r.url()).pathname.split('/data/')[1] ?? ''))
    await page.goto(`${HOME}?l=es&still`)
    await page.waitForSelector('.strip')
    await page.waitForTimeout(600)
    assert.deepEqual(files.filter((f) => /goods|prices|branches/.test(f)), [], 'nothing of the large catalogue')
    await page.getByRole('searchbox').focus()
    await page.waitForResponse((r) => r.url().endsWith('goods.json'))
    return `${files.filter(Boolean).join(', ')} and then goods.json`
  },

  async 'the search forgives accents and mistakes, and says when it guesses'(browser) {
    const { page, asked, errors } = await visit(browser)
    const box = page.getByRole('searchbox')
    const answer = page.locator('.answer').first()
    const names = () => page.locator('.card .n').allInnerTexts()
    await box.click()
    await box.fill('CAFE virginia')
    await answer.filter({ hasText: 'productos' }).waitFor()
    for (const n of await names()) assert.match(n, /virginia/i)
    const exact = digits(await answer.innerText())
    assert.ok(exact > 5, `${exact}`)
    await box.fill('shanpoo')
    await answer.filter({ hasText: 'lo más parecido' }).waitFor()
    assert.match((await names())[0]!, /shampoo/i)
    await box.fill('7790895000997')
    await answer.filter({ hasText: 'Un producto' }).waitFor()
    assert.match((await names())[0]!, /Coca-Cola/)
    await box.fill('qwxzk')
    await page.getByText('No encontramos «qwxzk»').waitFor()
    await box.fill('')
    assert.deepEqual([asked, errors], [[], []])
    return `${exact} coffees`
  },

  async 'every aisle opens, filters by type and shows more, with the keyboard'(browser) {
    const { page, errors } = await visit(browser)
    let types = 0
    const aisles = page.locator('.aisles button')
    for (let i = 1; i < (await aisles.count()); i++) {
      await aisles.nth(i).focus()
      await page.keyboard.press('Enter')
      const kind = page.locator('.kind select')
      await kind.waitFor()
      const options = await kind.locator('option').allInnerTexts()
      assert.ok(options.length > 1, await aisles.nth(i).innerText())
      types += options.length - 1
      const [, all] = options.map(digits) as [number, number]
      await kind.selectOption({ index: 1 })
      const cards = await page.locator('.card').count()
      const said = await page.locator('.rest').innerText().catch(() => '')
      assert.equal(said ? digits(said.split(' de ')[1]!) : cards, all, options[1])
    }
    await aisles.nth(1).focus()
    await page.keyboard.press('Enter')
    const before = await page.locator('.card').count()
    await page.getByRole('button', { name: 'Ver más' }).focus()
    await page.keyboard.press('Enter')
    await page.waitForFunction((n) => document.querySelectorAll('.card').length > n, before)
    assert.ok(await page.locator('.card').nth(before).locator('.pick').evaluate((e) => e === document.activeElement), 'the first new one')
    await page.keyboard.press('Space')
    assert.equal(await page.locator('.card').nth(before).locator('output').innerText(), '1')
    assert.deepEqual(errors, [])
    return `${types} types in ${(await aisles.count()) - 1} aisles`
  },

  async 'any cart of the whole catalogue adds up the published prices, and says what is missing where'(browser) {
    const roll = dice(26)
    let sums = 0
    let absent = 0
    for (const { id, file } of index.regions) {
      const bit = 1 << index.regions.findIndex((r) => r.id === id)
      const sold = whole.products.flatMap((p, i) => (i >= whole.first && p.regions! & bit && p.shops! > 2 ? [i] : []))
      for (const size of [3, 12, 30]) {
        const basket = new Map(Array.from({ length: size }, () => [sold[Math.floor(roll() * sold.length)]!, 1 + Math.floor(roll() * 3)] as const))
        const data = region(file, [...basket.keys()])
        const fair = compare(data, basket, 0, LAST, false)
        const { page, errors } = await visit(browser, `?l=es&r=${file}&still&b=${address(basket)}`)
        await page.waitForFunction(() => !document.querySelector('.card .p')?.textContent?.includes('…'))
        await settled(page)
        const seen = await strips(page)
        assert.deepEqual(seen.map((s) => s.shop).sort(), fair.shops.map((s) => data.shops[s]!.name).sort(), `${file} ${size}`)
        for (const s of seen) {
          const shop = data.shops.find((x) => x.name === s.shop)!
          const sum = fair.products.reduce((a, p) => a + basket.get(p)! * shop.more!.get(p)!.regular[LAST]!, 0)
          assert.ok(fair.products.every((p) => shop.more!.get(p)!.regular[LAST]), 'only what every shown shop sells')
          assert.equal(digits(s.total), sum, `${file} ${s.shop}`)
          sums++
        }
        if (fair.missing.length || fair.out.length) {
          const told = await page.locator('.lacks div').evaluateAll((all) => all.map((d) => d.querySelector('dt')!.textContent))
          const real = gaps(data, basket, LAST)
          assert.deepEqual(told, real.map((g) => data.shops[g.shop]!.name))
          absent += real.reduce((n, g) => n + g.products.length, 0)
          const verdict = await page.locator('.verdict').innerText()
          if (fair.missing.length && fair.products.length) assert.ok(verdict.includes(`Comparamos ${fair.products.length} de tus ${basket.size}`), verdict)
        }
        assert.deepEqual(errors, [])
        await page.context().close()
      }
    }
    return `${sums} totals in 18 carts, ${absent} gaps told`
  },

  async 'links from before the large catalogue open the same cart'(browser) {
    const old = '7793704000928_7790895000997x2_7791293043791_7790742348302x6'
    const { page } = await visit(browser, `?l=es&r=cuyo&p=1&b=${old}`)
    await page.waitForSelector('.strip')
    assert.equal(await page.locator('.ticket li').count(), 4)
    assert.ok(page.url().includes(`b=${old}`) && page.url().includes('r=cuyo'), page.url())
    const gone = await visit(browser, `?l=es&still&b=${old}_7790000000001`)
    await gone.page.getByText('Un producto de esta dirección ya no se vende').waitFor()
    assert.equal(await gone.page.locator('.ticket li').count(), 4)
    return 'ok'
  },

  async 'the map prices a product of the large catalogue in every branch'(browser) {
    const p = whole.products.findIndex((x, i) => i >= whole.first && x.shops! >= 8)
    const count = load<{ branches: unknown[] }>('branches').branches.length
    const { file, start, size } = shelf(p)
    const real = [...readBranchPrices(bytes(`branches/${file}`), size, count)[p - start]!.regular].filter(Boolean)
    const { page, errors } = await visit(browser, `?l=es&still&b=${whole.products[p]!.code}`)
    await page.locator('.places').scrollIntoViewIfNeeded()
    await page.waitForSelector('.best li')
    await page.getByRole('button', { name: 'Todo el país' }).click()
    await page.getByRole('heading', { name: 'cadena en el país' }).waitFor()
    const cheapest = Math.min(...(await page.locator('.best li .v').allInnerTexts()).map(digits))
    assert.equal(cheapest, Math.min(...real))
    assert.deepEqual(errors, [])
    return `${whole.products[p]!.es}: ${real.length} branches, from $${cheapest}`
  },

  async 'when a file of the catalogue fails, the page says it and tries again'(browser) {
    const { page } = await visit(browser)
    let broken = true
    await page.route(/goods\.json|prices\//, (r) => (broken ? r.abort() : r.continue()))
    await page.getByRole('searchbox').fill('detergente')
    const again = page.locator('.answer').getByRole('button', { name: 'Probar otra vez' })
    await again.waitFor()
    broken = false
    await again.click()
    await page.locator('.answer').filter({ hasText: /\d+ productos/ }).waitFor()
    await page.waitForFunction(() => !document.querySelector('.cards')!.textContent!.includes('…'))
    return 'recovered'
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
    // Those with the whole cart, cheapest first, and then the estimates.
    const guessed = (await page.locator('.best li').allInnerTexts()).map((r) => /Estimado/.test(r))
    assert.deepEqual(guessed, [...guessed].sort((a, b) => Number(a) - Number(b)))
    const all = await totals()
    for (const kind of [false, true]) {
      const part = all.filter((_, i) => guessed[i] === kind)
      assert.deepEqual(part, [...part].sort((a, b) => a - b))
    }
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

  async 'a region that does not load leaves the page as it was'(browser) {
    const { page } = await visit(browser)
    let broken = true
    const other = index.regions[1]!
    await page.route(`**/${other.file}.json`, (r) => (broken ? r.abort() : r.continue()))
    const before = await page.locator('.say').innerText()
    const pick = page.getByRole('combobox', { name: 'Región' })
    await pick.selectOption(other.id)
    await page.getByText(`No pudimos cargar los precios de ${other.es}`).waitFor()
    assert.equal(await page.locator('.say').innerText(), before)
    assert.equal(await pick.inputValue(), index.regions[0]!.id)
    broken = false
    await page.getByRole('button', { name: 'Probar otra vez' }).click()
    await page.waitForFunction((r) => new URLSearchParams(location.search).get('r') === r, other.file)
    assert.notEqual(await page.locator('.say').innerText(), before)
    return other.es
  },

  async 'an accessibility review finds nothing, in both languages'(browser) {
    const found: string[] = []
    for (const [l, width] of [['es', 1440], ['en', 390]] as const) {
      const { page } = await visit(browser, `?l=${l}&still`, { viewport: { width, height: 900 }, reducedMotion: 'reduce' })
      await page.locator('.places').scrollIntoViewIfNeeded()
      await page.waitForSelector('.best li')
      // With an answer on the shelf, and a cart in which something is missing.
      await page.getByRole('searchbox').fill('vino')
      await page.locator('.answer').filter({ hasText: /\d/ }).waitFor()
      await page.evaluate(axe)
      const result = await page.evaluate(() =>
        (window as unknown as { axe: { run: () => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }> } }).axe.run(),
      )
      for (const v of result.violations) found.push(`${l} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 110)).join(' | ')}`)
    }
    assert.deepEqual(found, [])
    return 'axe, 0 violations'
  },

  async 'nothing overflows, in every region, on seven screens and with letters twice as big'(browser) {
    const sizes: [number, number, number?][] = [
      [1440, 900], [1920, 1080], [1024, 768], [768, 1024], [390, 844], [320, 568], [844, 390],
      [1440, 900, 32], [390, 844, 32],
    ]
    const wrong: string[] = []
    await Promise.all(
      sizes.map(async ([width, height, letters], i) => {
        for (const l of ['es', 'en']) {
          for (const r of index.regions.filter((_, k) => k === 0 || k === 1 + (i % 5))) {
            const { page } = await visit(browser, `?l=${l}&r=${r.file}&still&s=x`, { viewport: { width, height } })
            await page.waitForSelector('.strip')
            if (letters) {
              const session = await page.context().newCDPSession(page)
              await session.send('Page.setFontSizes', { fontSizes: { standard: letters } })
            }
            await page.getByRole('searchbox').fill(l === 'es' ? 'acondicionador' : 'dog food')
            await page.locator('.answer').filter({ hasText: /\d/ }).waitFor()
            await page.locator('.proof').scrollIntoViewIfNeeded()
            await settled(page)
            const found = await page.evaluate(() => {
              const out: string[] = []
              if (document.documentElement.scrollWidth > innerWidth) {
                const wide = [...document.querySelectorAll('main *')].filter(
                  (e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.strips, .aisles, svg'),
                )
                out.push(`the page is too wide: ${wide.slice(0, 3).map((e) => `${e.tagName}.${e.className} ${e.textContent!.slice(0, 40)}`)}`)
              }
              for (const box of document.querySelectorAll('.card .p, .card .n, .tag b, .strip .sum b, .ticket .v, .where p')) {
                const holder = box.closest('.card, .strip, .ticket, .where')!.getBoundingClientRect()
                const range = document.createRange()
                range.selectNodeContents(box)
                if (getComputedStyle(box).overflowX === 'hidden') continue
                if (range.getBoundingClientRect().right > holder.right + 4) out.push(`${box.className || box.tagName}: ${box.textContent}`)
              }
              return out.slice(0, 4)
            })
            wrong.push(...found.map((f) => `${width}x${height}${letters ? ' twice' : ''} ${l} ${r.file} ${f}`))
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
  build: { outDir: process.env.DIST ?? 'dist' },
  preview: { port: PORT, strictPort: true },
})
// The page has no 3D, so the check does not need a graphics card.
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--disable-gpu'] })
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
