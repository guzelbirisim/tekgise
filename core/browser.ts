// Fetching through a real browser, for sellers that ask a visitor to prove it is one.
//
// Some sellers answer a plain request from a server with a "checking your browser" page. An ordinary Chromium,
// started here with nothing altered, passes that check the way any visitor's browser does. Requests are then made
// from inside a page on the seller's own site, so they use the browser's own network stack and cookies.
//
// Turned on per seller with TEKGISE_BROWSER_HOSTS (comma-separated domains). Needs the `playwright` package,
// its Chromium (`npx playwright install --with-deps chromium`) and a display (`xvfb-run` on a server).
import { HttpError, sleep } from './http.ts'

const HOSTS = (process.env.TEKGISE_BROWSER_HOSTS ?? '').split(',').map(h => h.trim()).filter(Boolean)
export const viaBrowser = (host: string) => HOSTS.some(h => host === h || host.endsWith(`.${h}`))

let browser: any
let context: any
const pages = new Map<string, any>()

async function start() {
  if (context) return
  // Named indirectly so the server bundle does not try to include the browser driver.
  const name = 'playwright'
  const { chromium } = await import(name)
  browser = await chromium.launch({ headless: false })
  context = await browser.newContext({ locale: 'tr-TR', timezoneId: 'Europe/Istanbul', viewport: { width: 1366, height: 800 } })
}

/** A page sitting on the seller's site, past any browser check. */
async function pageFor(origin: string) {
  const open = pages.get(origin)
  if (open && !open.isClosed()) return open
  await start()
  const page = await context.newPage()
  await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  for (let i = 0; i < 15; i++) {
    const title: string = await page.title().catch(() => '')
    const html: string = await page.content().catch(() => '')
    if (/Attention Required|you have been blocked/i.test(html)) throw new HttpError(403, `${origin} (firewall block)`)
    if (!/Just a moment|Bir dakika/i.test(title)) { pages.set(origin, page); return page }
    await sleep(3000)
  }
  await page.close().catch(() => {})
  throw new HttpError(403, `${origin} (browser check did not finish)`)
}

export async function browserText(url: string, init: RequestInit = {}): Promise<string> {
  const origin = new URL(url).origin
  for (let attempt = 0; ; attempt++) {
    const page = await pageFor(origin)
    const result: { status: number, text: string } = await page.evaluate(async (req: { url: string, method?: string, headers?: Record<string, string>, body?: string }) => {
      const res = await fetch(req.url, { method: req.method, headers: req.headers, body: req.body, credentials: 'include' })
      return { status: res.status, text: await res.text() }
    }, { url, method: init.method, headers: init.headers as Record<string, string> | undefined, body: typeof init.body === 'string' ? init.body : undefined })
    if (result.status >= 200 && result.status < 300) return result.text
    // The check can expire mid-run; a fresh page takes it again once.
    if (result.status === 403 && attempt === 0) { pages.delete(origin); await page.close().catch(() => {}); continue }
    throw new HttpError(result.status, url)
  }
}

export async function closeBrowser() {
  pages.clear()
  await context?.close().catch(() => {})
  await browser?.close().catch(() => {})
  context = browser = undefined
}
