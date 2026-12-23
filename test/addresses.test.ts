// Addresses that search engines and shared links rely on: rebuilt from hand-made listings in a throwaway database.
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rmSync } from 'node:fs'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import type { Listing } from '../core/db.ts'

const file = join(tmpdir(), `tekgise-addresses-${process.pid}.db`)
process.env.TEKGISE_DB = file
const { applyDetail, db } = await import('../core/db.ts')
const { build, groupKey } = await import('../core/build.ts')
const { movedPath } = await import('../core/addresses.ts')
const { eventIdOf, eventPath } = await import('../core/paths.ts')
const { getArtist, getEvent, getVenue, searchEvents, sitemapPages } = await import('../core/query.ts')
const { mergeEvents, splitSeller } = await import('../core/admin.ts')
const { isPoster } = await import('../core/posters.ts')

const day = (offset: number) => new Date(Date.now() + offset * 86400e3).toISOString().slice(0, 10)
const listing = (source: string, eventKey: string, title: string, over: Partial<Listing> = {}): Listing =>
  ({ source, sourceId: `${eventKey}-${over.startsAt ?? ''}`, eventKey, url: `https://${source}.test/${eventKey}`, title, startsAt: `${day(10)}T21:00`, venue: 'JJ Arena Ataşehir', city: 'İstanbul', lat: 40.9975, lon: 29.1003, priceMin: 1000, srcCat: source === 'biletix' ? 'rock$MUSIC' : 'Konser', performers: [title], ...over })
const put = (l: Listing) => applyDetail(l.source, l.eventKey, [l])
const drop = (source: string, key: string) => db().prepare('delete from listings where source = ? and event_key = ?').run(source, key)
const idAt = (source: string, key: string) => (db().prepare('select event_id from listings where source = ? and event_key = ?').get(source, key) as any).event_id as string
const oldId = (l: Listing) => createHash('sha1').update(groupKey({ source: l.source, event_key: l.eventKey, city: l.city, venue: l.venue })).digest('hex').slice(0, 10)

beforeEach(() => {
  for (const { name } of db().prepare(`select name from sqlite_master where type = 'table' and name not like 'events_fts_%' and name not like 'sqlite_%'`).all() as { name: string }[]) db().exec(`delete from ${name}`)
})
afterAll(() => { db().close(); for (const end of ['', '-wal', '-shm']) rmSync(file + end, { force: true }) })

describe('an event keeps its address', () => {
  const late = listing('biletix', 'z9', 'Duman'), early = listing('biletimgo', 'a1', 'Duman')

  it('when another seller joins, leaves, or a build in between misses one', () => {
    put(late); build()
    const id = idAt('biletix', 'z9')
    expect(id).toBe(oldId(late))
    put(early); build()
    expect(idAt('biletimgo', 'a1')).toBe(id)
    drop('biletix', 'z9'); build({ record: false })
    expect(idAt('biletimgo', 'a1')).toBe(id)
    put(late); build()
    expect(idAt('biletix', 'z9')).toBe(id)
  })

  it('and addresses from before they were kept lead to it', () => {
    put(late); put(early); build()
    const id = idAt('biletix', 'z9')
    for (const old of [oldId(late), oldId(early)]) expect(getEvent(old)!.event.id).toBe(id)
    expect(movedPath(`/e/${oldId(late)}`)).toBe(`/etkinlik/duman-istanbul-${id}`)
    expect(movedPath(`/etkinlik/eski-ad-${oldId(early)}`)).toBe(`/etkinlik/duman-istanbul-${id}`)
    expect(movedPath(`/etkinlik/duman-istanbul-${id}`)).toBeNull()
    expect(movedPath('/e/0000000000')).toBeNull()
  })

  it('when two are merged, and gets the second back when they are split again', async () => {
    const a = listing('biletix', 'b1', 'Teoman'), b = listing('bubilet', 'b2', 'Bambaşka Bir Gece', { startsAt: `${day(10)}T18:00` })
    put(a); put(b); build()
    const first = idAt('biletix', 'b1'), second = idAt('bubilet', 'b2')
    expect(first).not.toBe(second)
    const merged = (await mergeEvents(first, second))!.id!
    const gone = merged === first ? second : first
    expect(getEvent(gone)!.event.id).toBe(merged)
    await splitSeller(merged, 'bubilet')
    const ids = [idAt('biletix', 'b1'), idAt('bubilet', 'b2')]
    expect(new Set(ids).size).toBe(2)
    expect(ids).toContain(merged)
    for (const id of ids) expect(getEvent(id)!.event.id).toBe(id)
  })

  it('when its seller corrects the name of the hall, which keeps leading there too', () => {
    put(late); build()
    const id = idAt('biletix', 'z9')
    put({ ...late, venue: 'JJ Arena Ataşehir Büyük Salon' }); build()
    expect(idAt('biletix', 'z9')).toBe(id)
    expect(getVenue('jj-arena-atasehir-istanbul')!.venue.events).toBe(1)
    // Moved to another hall: that one gets an address of its own.
    put({ ...late, venue: 'Volkswagen Sahnesi', lat: 41.1, lon: 29.0 }); build()
    expect(getEvent(id)!.event.venueSlug).toBe('volkswagen-sahnesi-istanbul')
  })
})

it('writes event addresses in words, with the city once', () => {
  expect(eventPath({ id: '291ea7cf03', title: 'Şebnem Ferah', city: 'İzmir' })).toBe('/etkinlik/sebnem-ferah-izmir-291ea7cf03')
  expect(eventPath({ id: '291ea7cf03', title: 'İzmir Turu', city: 'İzmir' })).toBe('/etkinlik/izmir-turu-291ea7cf03')
  expect(eventPath({ id: '291ea7cf03', title: '???', city: null })).toBe('/etkinlik/291ea7cf03')
  expect(eventPath({ id: '291ea7cf03', title: 'uzun '.repeat(40), city: null }).length).toBeLessThan(110)
  expect(eventIdOf('sebnem-ferah-izmir-291ea7cf03')).toBe('291ea7cf03')
})

it('keeps the page of an artist and a venue after the last date, but not of a theatre in the performer field', () => {
  put(listing('biletix', 'p1', 'Duman', { image: 'https://www.biletix.com/duman.jpg' }))
  put(listing('biletix', 'p2', 'Hamlet', { srcCat: 'tiyatro$ART', performers: ['Ali Veli'], venue: 'Küçük Oda', startsAt: `${day(9)}T20:00` }))
  build()
  expect(getArtist('duman')).toMatchObject({ artist: { events: 1 }, past: [], price: 1000, next: { title: 'Duman' } })
  // The night has come and gone.
  db().exec(`update listings set starts_at = '${day(-3)}T21:00'`)
  db().exec(`update events set first_start = '${day(-3)}T21:00', last_start = '${day(-3)}T21:00'`)
  build(); build()
  expect(searchEvents({}).total).toBe(0)
  expect(getArtist('duman')).toMatchObject({ artist: { name: 'Duman', events: 0, image: 'https://www.biletix.com/duman.jpg' }, next: null, past: [{ title: 'Duman', city: 'İstanbul' }] })
  expect(getArtist('duman')!.past).toHaveLength(1)
  expect(getArtist('ali-veli')).toBeNull()
  expect(getVenue('jj-arena-atasehir-istanbul')).toMatchObject({ venue: { events: 0 }, past: [{ title: 'Duman' }] })
  expect(sitemapPages().map(p => p.path)).toContain('/sanatci/duman')
})

it('dates a page in the sitemap by its last real change', () => {
  const l = listing('biletix', 's1', 'Duman')
  put(l); build()
  db().exec(`update event_state set changed_at = '2026-01-02T00:00:00Z'`)
  const changed = () => sitemapPages().find(p => p.path.startsWith('/etkinlik/duman'))!.changed!.slice(0, 10)
  build()
  expect(changed()).toBe('2026-01-02')
  put({ ...l, priceMin: 900 }); build()
  expect(changed()).toBe(new Date().toISOString().slice(0, 10))
})

it('resizes only posters the site shows, from sellers it knows', () => {
  put(listing('biletix', 'i1', 'Duman', { image: 'https://www.biletix.com/a.jpg' }))
  put(listing('biletix', 'i2', 'Teoman', { image: 'https://10.0.0.1/a.jpg', startsAt: `${day(11)}T21:00` }))
  build()
  expect(isPoster('https://www.biletix.com/a.jpg')).toBe(true)
  for (const u of ['https://www.biletix.com/b.jpg', 'https://10.0.0.1/a.jpg', 'http://www.biletix.com/a.jpg', 'file:///etc/passwd', 'x']) expect(isPoster(u)).toBe(false)
})
