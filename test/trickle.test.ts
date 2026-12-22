// Reading a rate-limited seller bit by bit, against a throwaway database and a made-up Bubilet.
import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const file = join(tmpdir(), `tekgise-trickle-${process.pid}.db`)
process.env.TEKGISE_DB = file
process.env.TEKGISE_GAP_MS = '1'
const { applyDetail, applyKeys, db, recordRun } = await import('../core/db.ts')
const { list } = await import('../core/ingest.ts')
const { answered, dueQueue, paceOf, refusedAt, trickle } = await import('../core/trickle.ts')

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
  it('stops at the first refusal and waits as long as it was asked to', async () => {
    applyKeys('bubilet', Array.from({ length: 60 }, (_, i) => key(`e${i}`)))
    let calls = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (++calls <= 30 ? page(String(url)) : new Response('', { status: 429, headers: { 'retry-after': '7200' } }))))
    await trickle()
    expect(calls).toBe(31)
    expect(db().prepare('select count(*) n from listings').get()).toEqual({ n: 30 })
    expect(paceOf('bubilet').until - Date.now()).toBeGreaterThan(1.9 * HOUR)
    // Still told to wait: not one more request. The refused page is not counted as failed.
    await trickle()
    expect(calls).toBe(31)
    expect(dueQueue('bubilet', 60)).toHaveLength(30)
    expect(db().prepare('select ok, count from runs').all()).toEqual([{ ok: 1, count: 30 }])
  })
  it('keeps reading until nothing is due, getting faster on the way', async () => {
    applyKeys('bubilet', Array.from({ length: 150 }, (_, i) => key(`e${i}`)))
    vi.stubGlobal('fetch', vi.fn(async (url: string) => page(String(url))))
    const before = paceOf('bubilet')
    await trickle()
    expect(dueQueue('bubilet', 60)).toEqual([])
    expect(paceOf('bubilet').gap).toBeLessThan(before.gap * 0.6)
  })
  it('never stays away longer than a day, whatever the seller asks', () => {
    const pace = { ...paceOf('bubilet'), gap: 1000 }
    for (const asked of [1e20, Infinity, -5, undefined]) {
      const wait = refusedAt(pace, 429, 0, asked).until - Date.now()
      expect(wait).toBeGreaterThan(50e3)
      expect(wait).toBeLessThanOrEqual(24 * HOUR)
    }
    expect(refusedAt({ ...pace, strikes: 5000 }, 403, 0).until - Date.now()).toBeLessThanOrEqual(24 * HOUR)
    // A bad value that was already stored heals too.
    db().prepare('insert or replace into meta (key, value) values (?, ?)').run('pace:bubilet', JSON.stringify({ gap: 4000, until: 9e15, strikes: 1 }))
    expect(paceOf('bubilet').until - Date.now()).toBeLessThanOrEqual(24 * HOUR)
  })
  it('does not call a refused catalogue a failure while the last one is recent', async () => {
    applyKeys('bubilet', [key('e')])
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 429 })))
    await trickle()
    const lists = () => db().prepare(`select ok from runs where kind = 'list' order by rowid`).all()
    recordRun('bubilet', 'list', 100, true)
    await list('bubilet')
    expect(lists()).toEqual([{ ok: 1 }])
    db().exec('delete from runs')
    await list('bubilet')
    expect(lists()).toEqual([{ ok: 0 }])
  })
  it('takes its pace from what the seller really allowed, waits included', () => {
    // 900 pages in ten minutes, then refused for fifty: that seller allows 900 an hour, one every four seconds.
    const refused = refusedAt({ ...paceOf('bubilet'), gap: 600, pages: 900, from: Date.now() - HOUR }, 429, 0)
    expect(refused.until - Date.now()).toBeLessThanOrEqual(60e3)
    expect(refusedAt(refused, 429, 0).until - Date.now()).toBeGreaterThan(110e3)
    const pace = answered(refused)
    expect(pace.strikes).toBe(0)
    expect(pace.gap / 1000).toBeCloseTo(3.9, 0)
    expect(answered(pace).gap).toBeLessThan(pace.gap)
    expect(refusedAt(refused, 403, 0).until - Date.now()).toBeGreaterThan(1.9 * HOUR)
  })
  // Pretend sellers, each allowing so many pages in any stretch of time. Two simulated days; the second one counts.
  it.each([[900, 60], [3000, 60], [6000, 60], [40, 1], [90, 1]])('gets most of what a limit of %i pages in %i minutes allows', (allowed, minutes) => {
    let clean = 0, refusals = 0, total = 0
    const sent: number[] = [], begin = Date.now()
    vi.useFakeTimers({ toFake: ['Date'], now: begin })
    let pace = paceOf('nobody')
    const passed = () => Date.now() - begin, pass = (ms: number) => vi.setSystemTime(Date.now() + ms)
    while (passed() < 48 * HOUR) {
      while (sent.length && sent[0]! <= passed() - minutes * 60e3) sent.shift()
      const counts = passed() > 24 * HOUR
      if (sent.length >= allowed) {
        pace = refusedAt(pace, 429, clean)
        clean = 0
        if (counts) refusals++
        pass(pace.until - Date.now())
        continue
      }
      sent.push(passed())
      if (counts) total++
      if (++clean === 25) { pace = answered(pace); clean = 0 }
      pass(Math.max(1, Math.round(pace.gap)))
    }
    vi.useRealTimers()
    const share = total / Math.min(24 * HOUR / 450, allowed * 24 * 60 / minutes)
    expect(share).toBeGreaterThan(0.75)
    expect(refusals / total).toBeLessThan(0.02)
  })
})
