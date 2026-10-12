// The merge step, run against a throwaway database with hand-made listings.
import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Listing } from '../core/db.ts'

const file = join(tmpdir(), `tekgise-test-${process.pid}.db`)
process.env.TEKGISE_DB = file

const { applyDetail, db } = await import('../core/db.ts')
const { build, groupKey } = await import('../core/build.ts')
const { searchEvents, getEvent } = await import('../core/query.ts')

const day = (offset: number) => new Date(Date.now() + offset * 86400e3).toISOString().slice(0, 10)
const D = day(10)

function listing(source: string, eventKey: string, title: string, over: Partial<Listing> = {}): Listing {
  return { source, sourceId: `${eventKey}-${over.startsAt ?? ''}`, eventKey, url: `https://${source}.test/${eventKey}`, title, startsAt: `${D}T21:00`, venue: 'JJ Arena Ataşehir', city: 'İstanbul', lat: 40.9975, lon: 29.1003, priceMin: 1000, ...over }
}
const put = (l: Listing) => applyDetail(l.source, l.eventKey, [l])
const eventOf = (source: string, eventKey: string) => (db().prepare('select event_id from listings where source = ? and event_key = ?').get(source, eventKey) as any).event_id as string

beforeAll(() => {
  // The same concert at three sellers, each naming it differently.
  put(listing('biletix', 'bx1', 'Duman', { srcCat: 'rock$MUSIC', performers: ['Duman'] }))
  put(listing('biletinial', 'muzik/duman', 'Duman Konseri', { venue: 'JJ Arena', priceMin: 1100 }))
  // Passo sends 0, 0 for coordinates; that must not keep it apart.
  put(listing('passo', 'duman/1', 'Duman | İstanbul', { lat: 0, lon: 0, priceMin: 1200 }))

  // A different act the same night at the same hall stays separate.
  put(listing('biletix', 'bx2', 'Teoman', { srcCat: 'rock$MUSIC', startsAt: `${D}T18:00` }))

  // One act, two sellers disagreeing about the hall: still one concert.
  put(listing('biletix', 'bx3', 'Cem Adrian', { srcCat: 'alternatif$MUSIC', city: 'İzmir', venue: 'Arena A', lat: 38.42, lon: 27.14 }))
  put(listing('bubilet', '/izmir/etkinlik/cem-adrian', 'Cem Adrian', { srcCat: 'Konser', city: 'İzmir', venue: 'Sahne B', lat: 38.47, lon: 27.2 }))

  // The same play at two theatres at the same hour is two events.
  put(listing('biletix', 'bx4', 'Kocamın Karısı', { srcCat: 'tiyatro$ART', venue: 'Kadıköy Halk Eğitim', lat: 40.99, lon: 29.03 }))
  put(listing('bubilet', '/istanbul/etkinlik/kocamin-karisi', 'Kocamın Karısı', { srcCat: 'Tiyatro', venue: 'Bakırköy Yunus Emre', lat: 40.98, lon: 28.87 }))

  // A price far below the other seller's for the same session is not trusted.
  put(listing('biletix', 'bx5', 'DJ Gecesi', { srcCat: 'party$MUSIC', priceMin: 60, venue: 'Kulüp X' }))
  put(listing('bubilet', '/istanbul/etkinlik/dj-gecesi', 'DJ Gecesi', { srcCat: 'Konser', priceMin: 456, venue: 'Kulüp X' }))

  // Bubilet's placeholder performer is not an artist.
  put(listing('bubilet', '/ankara/etkinlik/oyun', 'Bir Oyun', { srcCat: 'Tiyatro', city: 'Ankara', venue: 'Sahne Ankara', performers: ['Sanatçı'], lat: 39.9, lon: 32.85 }))

  // One seller abbreviates the hall, the other spells it out and sends no coordinates.
  put(listing('biletix', 'bx6', 'Winnie The Pooh', { srcCat: 'tiyatro$FAMILY', venue: 'HOP Sahne - Bakırköy', lat: 40.979, lon: 28.873, startsAt: `${D}T13:00` }))
  put(listing('passo', 'winnie/1', 'Winnie The Pooh', { venue: 'House Of Performance - İstanbul', lat: 0, lon: 0, startsAt: `${D}T13:00` }))

  // A museum open every day for three weeks.
  applyDetail('biletix', 'muze', Array.from({ length: 21 }, (_, i) => listing('biletix', 'muze', 'Kum Heykel Müzesi', { srcCat: 'muze$OTHER', city: 'Antalya', venue: 'Lara', startsAt: `${day(1 + i)}T10:00`, sourceId: `muze-${i}` })))
  build()
})

afterAll(() => {
  db().close()
  for (const suffix of ['', '-wal', '-shm']) rmSync(file + suffix, { force: true })
})

describe('build', () => {
  it('merges one concert across sellers despite different titles, venue spellings and zero coordinates', () => {
    const id = eventOf('biletix', 'bx1')
    expect(eventOf('biletinial', 'muzik/duman')).toBe(id)
    expect(eventOf('passo', 'duman/1')).toBe(id)
    const { event, artists } = getEvent(id)!
    expect(event.sellers).toBe('biletinial,biletix,passo')
    expect(event.title).toBe('Duman')
    expect(event.priceMin).toBe(1000)
    expect(event.saving).toBe(200)
    expect([event.cat, event.sub]).toEqual(['konser', 'rock'])
    expect(artists.map((a: any) => a.name)).toEqual(['Duman'])
  })

  it('matches a hall to its abbreviation', () => expect(eventOf('passo', 'winnie/1')).toBe(eventOf('biletix', 'bx6')))

  it('keeps a different act at the same hall apart', () => expect(eventOf('biletix', 'bx2')).not.toBe(eventOf('biletix', 'bx1')))

  it('merges one act when sellers disagree on the hall', () => expect(eventOf('bubilet', '/izmir/etkinlik/cem-adrian')).toBe(eventOf('biletix', 'bx3')))

  it('does not merge the same play at two theatres', () => expect(eventOf('bubilet', '/istanbul/etkinlik/kocamin-karisi')).not.toBe(eventOf('biletix', 'bx4')))

  it('flags a price far below the other seller and leaves it out of the event price', () => {
    const { event, offers } = getEvent(eventOf('biletix', 'bx5'))!
    expect(event.priceMin).toBe(456)
    expect(offers.find((o: any) => o.source === 'biletix')!.suspect).toBe(1)
    expect(offers.find((o: any) => o.source === 'bubilet')!.suspect).toBe(0)
  })

  it('ignores placeholder performers', () => {
    expect(getEvent(eventOf('bubilet', '/ankara/etkinlik/oyun'))!.artists).toEqual([])
    expect(db().prepare(`select count(*) n from artists where slug = 'sanatci'`).get()).toEqual({ n: 0 })
  })

  it('marks a place that is open every day and keeps it out of dated lists', () => {
    const id = eventOf('biletix', 'muze')
    expect(getEvent(id)!.event.ongoing).toBe(1)
    expect(searchEvents({ cities: ['Antalya'] }).total).toBe(0)
    expect(searchEvents({ cities: ['Antalya'], ongoing: 'only' }).total).toBe(1)
    expect(searchEvents({ q: 'kum heykel' }).total).toBe(1)
  })

  it('honours a hand-made split on the next build', () => {
    const row = (source: string, key: string) => groupKey(db().prepare('select source, event_key, city, venue from listings where source = ? and event_key = ?').get(source, key) as any)
    db().prepare(`insert into overrides (kind, a, b, created_at) values ('split', ?, ?, ?)`).run(row('passo', 'duman/1'), row('biletix', 'bx1'), new Date().toISOString())
    db().prepare(`insert into overrides (kind, a, b, created_at) values ('split', ?, ?, ?)`).run(row('passo', 'duman/1'), row('biletinial', 'muzik/duman'), new Date().toISOString())
    build()
    expect(eventOf('passo', 'duman/1')).not.toBe(eventOf('biletix', 'bx1'))
    expect(eventOf('biletinial', 'muzik/duman')).toBe(eventOf('biletix', 'bx1'))
  })
})

describe('search', () => {
  it('filters by city and category with matching facet counts', () => {
    const r = searchEvents({ cities: ['İstanbul'], cats: ['konser'] })
    expect(r.items.map((e: any) => e.title).sort()).toEqual(['Duman', 'Duman', 'Teoman'].sort())
    expect(r.facets.cities.find(c => c.value === 'İzmir')?.count).toBe(1)
  })

  it('corrects a misspelt word that matches nothing', () => {
    const r = searchEvents({ q: 'teomn' })
    expect(r.corrected).toBe('teoman')
    expect(r.total).toBe(1)
  })

  it('records a price drop between builds', () => {
    put(listing('biletix', 'bx2', 'Teoman', { srcCat: 'rock$MUSIC', startsAt: `${D}T18:00`, priceMin: 700 }))
    build()
    const changes = getEvent(eventOf('biletix', 'bx2'))!.changes as any[]
    expect(changes[0]).toMatchObject({ kind: 'price_drop', old: '1000', new: '700' })
  })
})
