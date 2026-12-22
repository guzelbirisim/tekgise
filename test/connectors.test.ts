// Each connector is run against a real response saved under test/fixtures (see scripts/fixtures.mjs).
// When a seller changes its format, the matching test fails here instead of the site quietly going empty.
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

process.env.TEKGISE_GAP_MS = '1'
const { CONNECTORS } = await import('../core/connectors.ts')
const { EXTRA_CONNECTORS } = await import('../core/connectors-extra.ts')

const fixture = (path: string) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), 'utf8')
const connector = (source: string) => [...CONNECTORS, ...EXTRA_CONNECTORS].find(c => c.source === source)!

/** Answer fetches from fixtures: the first route whose text appears in the URL wins. Anything else is a 404. */
function serve(routes: [string, string][]) {
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => {
    const hit = routes.find(([part]) => String(url).includes(part))
    return new Response(hit ? fixture(hit[1]) : 'not found', { status: hit ? 200 : 404 })
  }))
}

// Fixtures are dated; freeze "today" just before they were captured so their events still count as upcoming.
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-12T09:00:00+03:00') }) })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const localTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
function wellFormed(rows: any[]) {
  for (const r of rows) {
    expect(r.title).toBeTruthy()
    expect(r.url).toMatch(/^https:\/\//)
    expect(r.startsAt).toMatch(localTime)
    expect(r.eventKey).toBeTruthy()
    expect(r.sourceId).toBeTruthy()
  }
}

describe('biletix', () => {
  it('lists events from the search index', async () => {
    serve([['/solr/tr/select', 'biletix/solr.json']])
    const { rows } = await connector('biletix').list()
    expect(rows).toHaveLength(3)
    wellFormed(rows!)
    expect(rows![0]!.srcCat).toMatch(/\$MUSIC$/)
    expect(rows![0]!.city).toBeTruthy()
  })
  it('reads sessions, price and coordinates from the event API', async () => {
    serve([['/solr/tr/select', 'biletix/solr.json'], ['/getPerformanceList/', 'biletix/performances.json'], ['/getEventDetail/', 'biletix/detail.json']])
    const stub = (await connector('biletix').list()).rows![0]!
    const rows = await connector('biletix').detail!(stub.eventKey, stub)
    expect(rows.length).toBeGreaterThan(0)
    wellFormed(rows)
    expect(rows[0]!.lat).toBeGreaterThan(30)
    expect(rows.some(r => (r.priceMin ?? 0) > 0)).toBe(true)
  })
  it('keeps sessions on sale that are marked inactive and drops the ones that are over', async () => {
    serve([['/solr/tr/select', 'biletix/solr.json']])
    const stub = (await connector('biletix').list()).rows![0]!
    const sample = JSON.parse(fixture('biletix/performances.json')).data[0]
    const data = ['s01_onsale', 's02_soldout', 's00_closed', 's04_cancelled', 's13_old_over'].map((status, i) => ({ ...sample, status, performanceCode: String(i), active: false }))
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => new Response(String(url).includes('/getPerformanceList/') ? JSON.stringify({ status: 'SUCCESS', data }) : fixture('biletix/detail.json'))))
    const rows = await connector('biletix').detail!(stub.eventKey, stub)
    expect(rows.map(r => r.soldOut)).toEqual([false, true])
  })
})

describe('passo', () => {
  const routes: [string, string][] = [['getallgenres', 'passo/genres.json'], ['allevents', 'passo/allevents.json'], ['geteventdetails', 'passo/detail.json']]
  it('lists events with a category and city', async () => {
    serve(routes)
    const { rows } = await connector('passo').list()
    expect(rows!.length).toBeGreaterThan(0)
    wellFormed(rows!)
    expect(rows![0]!.srcCat).toBeTruthy()
  })
  it('reads the price range and coordinates from the detail call', async () => {
    serve(routes)
    const stub = (await connector('passo').list()).rows![0]!
    const [row] = await connector('passo').detail!(stub.eventKey, stub)
    expect(row!.priceMin).toBeGreaterThan(0)
    expect(row!.priceMax).toBeGreaterThanOrEqual(row!.priceMin!)
    expect(row!.lat).toBeGreaterThan(30)
  })
})

describe('bugece', () => {
  it('lists events complete with price and coordinates', async () => {
    serve([['/api/list', 'bugece/list.json']])
    const result = await connector('bugece').list()
    expect(result.detailed).toBe(true)
    expect(result.rows).toHaveLength(3)
    wellFormed(result.rows!)
    expect(result.rows![0]!.lat).toBeGreaterThan(30)
  })
})

describe('biletinial', () => {
  // The listing answers every category with the same three items; rows are keyed by session, so they collapse.
  const routes: [string, string][] = [['eventGroupId', 'biletinial/list.json'], ['GetMoreItems', 'biletinial/list.json'], ['/tr-tr/', 'biletinial/event.html']]
  it('lists one row per session', async () => {
    // Page 0 answers, later pages are empty, as on the real site.
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => {
      const first = /page=0\b/.test(String(url)) || /eventGroupId=\d+.*page=1\b/.test(String(url))
      return new Response(first ? fixture('biletinial/list.json') : '{"items":[],"hasMore":false}')
    }))
    const { rows } = await connector('biletinial').list()
    expect(rows!.length).toBeGreaterThan(0)
    wellFormed(rows!)
    expect(rows![0]!.image).toMatch(/^https:\/\//)
  })
  it('reads each session with price and coordinates from the event page', async () => {
    serve(routes)
    const stub = { source: 'biletinial', sourceId: 'x', eventKey: 'muzik/x', url: 'https://biletinial.com/tr-tr/muzik/x', title: 'x', startsAt: '2026-10-20T20:00', venue: '', city: null }
    const rows = await connector('biletinial').detail!('muzik/x', stub)
    expect(rows.length).toBeGreaterThan(0)
    wellFormed(rows)
    expect(rows[0]!.lat).toBeGreaterThan(30)
    expect(rows.some(r => (r.priceMin ?? 0) > 0)).toBe(true)
    // Each session's own price, not the catalogue's one figure for every date.
    expect(rows.every(r => !r.seriesPrice)).toBe(true)
  })
})

describe('bubilet', () => {
  it('takes event pages from the sitemap and nothing else', async () => {
    serve([['sitemap.xml', 'bubilet/sitemap.xml']])
    const { keys } = await connector('bubilet').list()
    expect(keys).toHaveLength(3)
    expect(keys![0]).toMatch(/^\/[a-z-]+\/etkinlik\//)
  })
  it('reads sessions from the structured data on an event page', async () => {
    serve([['/etkinlik/', 'bubilet/event.html']])
    const rows = await connector('bubilet').detail!('/istanbul/etkinlik/ornek', null)
    expect(rows.length).toBeGreaterThan(0)
    wellFormed(rows)
    expect(rows[0]!.lat).toBeGreaterThan(30)
    expect(rows[0]!.priceMin).toBeGreaterThan(0)
    expect(rows[0]!.srcCat).toBeTruthy()
  })
})

describe('http', () => {
  it('waits as long as a 429 asks before trying again', async () => {
    const { fetchText } = await import('../core/http.ts')
    const answers = [new Response('', { status: 429, headers: { 'retry-after': '1' } }), new Response('ok')]
    vi.stubGlobal('fetch', vi.fn(async () => answers.shift()!))
    const started = performance.now()
    expect(await fetchText('https://busy.test/')).toBe('ok')
    expect(performance.now() - started).toBeGreaterThan(900)
  })
})

describe('smaller sellers', () => {
  it('İş Sanat lists its calendar, with hall and category from the performing arts page', async () => {
    // Every month answers with the same page; repeats collapse.
    serve([['etkinlik-takvimi', 'issanat/calendar.html'], ['sahne-sanatlari/etkinlikler', 'issanat/stage.html']])
    const { rows } = await connector('issanat').list()
    expect(rows!.length).toBeGreaterThan(10)
    wellFormed(rows!)
    expect(new Set(rows!.map(r => r.sourceId)).size).toBe(rows!.length)
    expect(rows!.find(r => r.eventKey === 'estrella-morente')).toMatchObject({ startsAt: '2027-01-27T20:30', venue: 'İş Kuleleri Salonu', city: 'İstanbul', srcCat: 'Konser' })
    expect(rows!.filter(r => r.city === 'Ankara').every(r => r.venue === 'İktisadi Bağımsızlık Müzesi' && !r.district)).toBe(true)
    expect(rows!.filter(r => r.title === 'Parlayan Yıldızlar').every(r => r.srcCat === 'Konser')).toBe(true)
  })
  it('İş Sanat links only to its own event pages', async () => {
    const page = (href: string) => `<div class="isan-info"><small>27 Ocak 2027 20:30 – 22:00</small><a class="isan-info-title" href="${href}">X</a><p>Levent</p></div>`
    const hrefs = ['https://issanat.com.tr/etkinlik/iyi/', '/etkinlik/goreli/', 'javascript:alert(1)//etkinlik/a/', 'https://evil.test/etkinlik/b/', 'https://issanat.com.tr.evil.test/etkinlik/c/']
    vi.stubGlobal('fetch', vi.fn(async () => new Response(hrefs.map(page).join(''))))
    const { rows } = await connector('issanat').list()
    expect(rows!.map(r => r.url)).toEqual(['https://issanat.com.tr/etkinlik/iyi/', 'https://issanat.com.tr/etkinlik/goreli/'])
  })
  it('Mobilet lists live events from its search call', async () => {
    serve([['searchEvent', 'mobilet/search.json']])
    const { rows } = await connector('mobilet').list()
    expect(rows!.length).toBeGreaterThan(0)
    wellFormed(rows!)
  })
  it('BiletimGO lists upcoming events, with their hour and city, from its calendar endpoint', async () => {
    // Every month answers with the same three events; they collapse into three rows.
    serve([['etk-tkvm-post-rsc', 'biletimgo/calendar.json']])
    const { rows } = await connector('biletimgo').list()
    expect(rows).toHaveLength(3)
    wellFormed(rows!)
    expect(rows!.every(r => r.city && !r.startsAt.endsWith('T00:00'))).toBe(true)
  })
})
