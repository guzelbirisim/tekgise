// Reading a rate-limited seller bit by bit, against a throwaway database and a made-up Bubilet.
import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const file = join(tmpdir(), `tekgise-trickle-${process.pid}.db`)
process.env.TEKGISE_DB = file
process.env.TEKGISE_GAP_MS = '1'
const { applyDetail, applyKeys, db } = await import('../core/db.ts')
const { dueQueue, paceOf, trickle } = await import('../core/trickle.ts')

const HOUR = 3600e3
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString()
const day = (offset: number) => new Date(Date.now() + offset * 24 * HOUR).toISOString().slice(0, 10)
const key = (name: string) => `/istanbul/etkinlik/${name}`
/** An event stored `hours` ago whose next session is in `days` days. */
function stored(name: string, days: number, hours: number) {
  applyDetail('bubilet', key(name), [{ source: 'bubilet', sourceId: name, eventKey: key(name), url: `https://www.bubilet.com.tr${key(name)}`, title: name, startsAt: `${day(days)}T21:00`, venue: 'Sahne', city: 'İstanbul' }])
  db().prepare('update fetches set fetched_at = ? where event_key = ?').run(ago(hours), key(name))
}
const page = (url: string) => new Response(`<script type="application/ld+json">${JSON.stringify({ '@type': 'Event', name: `Oyun ${url.split('/').at(-1)}`, startDate: `${day(9)}T20:00:00+03:00`, location: { name: 'Sahne', address: { addressLocality: 'İstanbul' } }, offers: { price: 500 } })}</script>`)

beforeEach(() => { for (const t of ['listings', 'fetches', 'runs', 'meta']) db().exec(`delete from ${t}`) })
afterAll(() => {
  vi.unstubAllGlobals()
  db().close()
  for (const suffix of ['', '-wal', '-shm']) rmSync(file + suffix, { force: true })
})

describe('trickle', () => {
  it('re-checks a show this week daily and a distant one rarely', () => {
    stored('yarin', 1, 25)
    stored('gelecek-hafta', 8, 25)
    stored('gelecek-hafta-eski', 8, 80)
    stored('uzak', 90, 80)
    stored('uzak-eski', 90, 250)
    expect(new Set(dueQueue('bubilet', 60))).toEqual(new Set([key('yarin'), key('gelecek-hafta-eski'), key('uzak-eski')]))
  })
  it('fetches missing events first but keeps room for re-checks', () => {
    for (let i = 0; i < 10; i++) stored(`eski${i}`, 1, 30 + i)
    applyKeys('bubilet', [...Array.from({ length: 10 }, (_, i) => key(`eski${i}`)), ...Array.from({ length: 20 }, (_, i) => key(`yeni${i}`))])
    const queue = dueQueue('bubilet', 9)
    expect(queue.map(k => k.includes('yeni'))).toEqual([true, true, true, true, true, true, false, false, false])
    expect(queue[6]).toBe(key('eski9'))
  })
  it('stops at the first refusal, waits, and slows down', async () => {
    applyKeys('bubilet', Array.from({ length: 30 }, (_, i) => key(`e${i}`)))
    let calls = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (++calls <= 5 ? page(String(url)) : new Response('', { status: 429, headers: { 'retry-after': '7200' } }))))
    const before = paceOf('bubilet')
    await trickle()
    expect(calls).toBe(6)
    expect(db().prepare('select count(*) n from listings').get()).toEqual({ n: 5 })
    const pace = paceOf('bubilet')
    expect(pace.gap).toBeGreaterThan(before.gap)
    expect(pace.until - Date.now()).toBeGreaterThan(1.9 * HOUR)
    // Still told to wait: not one more request. The refused page is not counted as failed.
    await trickle()
    expect(calls).toBe(6)
    expect(dueQueue('bubilet', 60)).toHaveLength(25)
    expect(db().prepare('select ok, count from runs').all()).toEqual([{ ok: 1, count: 5 }])
  })
  it('speeds up a little after a batch without refusals', async () => {
    applyKeys('bubilet', Array.from({ length: 30 }, (_, i) => key(`e${i}`)))
    vi.stubGlobal('fetch', vi.fn(async (url: string) => page(String(url))))
    const before = paceOf('bubilet')
    await trickle()
    expect(dueQueue('bubilet', 60)).toEqual([])
    expect(paceOf('bubilet')).toMatchObject({ strikes: 0, until: 0 })
    expect(paceOf('bubilet').gap).toBeLessThan(before.gap)
  })
})
