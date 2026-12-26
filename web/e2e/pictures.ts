/** The picture for shared links and the one in the README, from the built page: node e2e/pictures.ts */
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const PORT = Number(process.env.PORT ?? 5194)
const at = (path: string) => fileURLToPath(new URL(path, import.meta.url))
const server = await preview({ root: at('..'), build: { outDir: process.env.DIST ?? 'dist' }, preview: { port: PORT, strictPort: true } })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--disable-gpu'] })

const share = await browser.newPage({ viewport: { width: 1500, height: 788 }, deviceScaleFactor: 0.8 })
await share.goto(`http://localhost:${PORT}/?l=es&still`)
await share.waitForSelector('.strip')
await share.addStyleTag({ content: '.week, .picks, .langs, .build, .places, .proof, .fine { display: none !important } body { background: #ffd60a } h1 { font-size: 8.4rem !important; margin-top: -0.6rem }' })
await share.waitForTimeout(900)
await share.screenshot({ path: at('../public/share.png') })

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await page.goto(`http://localhost:${PORT}/?l=en&still`)
await page.waitForSelector('.strip')
await page.waitForTimeout(900)
await page.screenshot({ path: at('../../docs/img/page.png') })
await browser.close()
await server.close()
process.exit()
