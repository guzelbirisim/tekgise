// The merge step, run against a throwaway database with hand-made listings.
import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Listing } from '../core/db.ts'

const file = join(tmpdir(), `tekgise-test-${process.pid}.db`)
process.env.TEKGISE_DB = file

const { applyDetail, db, recordRun } = await import('../core/db.ts')
const { build, groupKey } = await import('../core/build.ts')
const { searchEvents, getEvent } = await import('../core/query.ts')
const { getStatus } = await import('../core/extras.ts')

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

  // Two clubs in one street, one hall under two spellings, and a seller without coordinates.
  put(listing('biletix', 'v1', 'Gece Bir', { srcCat: 'party$MUSIC', venue: 'Dorock XL Kadıköy', lat: 40.99, lon: 29.026, startsAt: `${day(20)}T21:00` }))
  put(listing('biletix', 'v2', 'Gece İki', { srcCat: 'party$MUSIC', venue: 'The Wall Saloon Kadıköy', lat: 40.9903, lon: 29.0262, startsAt: `${day(21)}T21:00` }))
  put(listing('bubilet', '/istanbul/etkinlik/v3', 'Gece Üç', { srcCat: 'Parti', venue: 'The Wall Performance', lat: 40.9903, lon: 29.0263, startsAt: `${day(22)}T21:00` }))
  put(listing('biletimgo', 'v4', 'Gece Dört', { srcCat: 'Parti', venue: 'Dorock XL Kadıköy', lat: null, lon: null, startsAt: `${day(23)}T21:00` }))
  // No city, but the coordinates or the hall's other listings give it.
  put(listing('bugece', 'v5', 'Kordon Gecesi', { venue: 'Kordon Bar', city: null, lat: 38.43, lon: 27.14, startsAt: `${day(24)}T21:00` }))
  put(listing('passo', 'v6', 'Gece Altı', { venue: 'The Wall Performance', city: null, lat: 0, lon: 0, startsAt: `${day(25)}T21:00` }))
  put(listing('biletix', 'v7', 'Test etkinliği Nagios', { venue: 'Kordon Bar', startsAt: `${day(26)}T21:00` }))

  // Bubilet's placeholder performer is not an artist.
  put(listing('bubilet', '/ankara/etkinlik/oyun', 'Bir Oyun', { srcCat: 'Tiyatro', city: 'Ankara', venue: 'Sahne Ankara', performers: ['Sanatçı'], lat: 39.9, lon: 32.85 }))

  // One seller abbreviates the hall, the other spells it out and sends no coordinates.
  put(listing('biletix', 'bx6', 'Winnie The Pooh', { srcCat: 'tiyatro$FAMILY', venue: 'HOP Sahne - Bakırköy', lat: 40.979, lon: 28.873, startsAt: `${D}T13:00` }))
  put(listing('passo', 'winnie/1', 'Winnie The Pooh', { venue: 'House Of Performance - İstanbul', lat: 0, lon: 0, startsAt: `${D}T13:00` }))

  // A play on two dates: one seller prices each date, the other gives one price for both (the cheaper date's).
  applyDetail('bubilet', '/istanbul/etkinlik/hamlet', [
    listing('bubilet', '/istanbul/etkinlik/hamlet', 'Hamlet', { srcCat: 'Tiyatro', venue: 'Harbiye Muhsin Ertuğrul', startsAt: `${D}T20:00`, priceMin: 1500, sourceId: 'h1' }),
    listing('bubilet', '/istanbul/etkinlik/hamlet', 'Hamlet', { srcCat: 'Tiyatro', venue: 'Harbiye Muhsin Ertuğrul', startsAt: `${day(11)}T20:00`, priceMin: 900, sourceId: 'h2' }),
  ])
  applyDetail('mobilet', '77', [
    listing('mobilet', '77', 'Hamlet', { venue: 'Harbiye Muhsin Ertuğrul', startsAt: `${D}T20:00`, priceMin: 900, seriesPrice: true, sourceId: 'm1' }),
    listing('mobilet', '77', 'Hamlet', { venue: 'Harbiye Muhsin Ertuğrul', startsAt: `${day(11)}T20:00`, priceMin: 900, seriesPrice: true, sourceId: 'm2' }),
  ])

  // A generic stand-up night: one catalogue entry with a wrong hall touches two clubs on two nights. The clubs stay apart.
  applyDetail('biletinial', 'stand-up/gecesi', [1, 2].map(n => listing('biletinial', 'stand-up/gecesi', 'Stand Up Gecesi', { srcCat: 'stand-up', venue: 'Sahne Zero', lat: null, lon: null, startsAt: `${day(11 + n)}T20:30`, priceMin: null, sourceId: `sg${n}` })))
  put(listing('bubilet', '/istanbul/etkinlik/sug-kadikoy', 'Stand Up Gecesi', { srcCat: 'Stand Up', venue: 'Corner Kadıköy', lat: 40.99, lon: 29.03, startsAt: `${day(12)}T20:30` }))
  put(listing('bubilet', '/istanbul/etkinlik/sug-taksim', 'Stand Up Gecesi', { srcCat: 'Stand Up', venue: 'Efsahne Beyoğlu', lat: 41.035, lon: 28.977, startsAt: `${day(13)}T20:30` }))

  // Two sellers, one concert, an hour apart on paper.
  put(listing('biletix', 'bx7', 'Oi Va Voi', { srcCat: 'rock$MUSIC', venue: 'Salon İKSV', lat: 41.031, lon: 28.979, startsAt: `${day(14)}T21:00` }))
  put(listing('bubilet', '/istanbul/etkinlik/oi-va-voi', 'Oi Va Voi', { srcCat: 'Konser', venue: 'Salon İKSV', lat: 41.031, lon: 28.979, startsAt: `${day(14)}T22:00`, priceMin: 800 }))

  // Passo's lowest category may be sold out; Bubilet's price is the cheapest ticket still on sale.
  put(listing('bubilet', '/istanbul/etkinlik/nutcracker', 'Nutcracker', { srcCat: 'Bale', venue: 'Zorlu PSM', lat: 41.067, lon: 29.017, startsAt: `${day(15)}T14:30`, priceMin: 3495 }))
  put(listing('passo', 'nutcracker/1', 'Nutcracker', { venue: 'Zorlu PSM', lat: 0, lon: 0, startsAt: `${day(15)}T14:30`, priceMin: 1495 }))

  // Passo gives every date of a play its own page; at one hall they are one event. The same play elsewhere is not.
  put(listing('passo', 'ana/1', 'Ana', { venue: 'Kadıköy Haldun Taner Sahnesi', lat: 40.99, lon: 29.024, startsAt: `${day(16)}T20:30` }))
  put(listing('passo', 'ana/2', 'Ana', { venue: 'Kadıköy Haldun Taner Sahnesi', lat: 40.99, lon: 29.024, startsAt: `${day(17)}T20:30` }))
  put(listing('passo', 'ana/3', 'Ana', { venue: 'Harbiye Muhsin Ertuğrul Sahnesi', lat: 41.046, lon: 28.989, startsAt: `${day(18)}T20:30` }))

  // A season ticket is not a show; a hall typed without decimal points still has a place.
  put(listing('passo', 'kombine/1', 'Fenerbahçe Basketbol 2026-2027 Sezonu Kombine', { venue: 'Ülker Spor ve Etkinlik Salonu', startsAt: `${day(20)}T17:00` }))
  put(listing('mobilet', '409', 'Kadıköy Komedi Gecesi', { venue: 'Vohu Sahne', lat: 409902813085199, lon: 29026455583963970, startsAt: `${day(21)}T20:30` }))

  // A museum open every day for three weeks.
  applyDetail('biletix', 'muze', Array.from({ length: 21 }, (_, i) => listing('biletix', 'muze', 'Kum Heykel Müzesi', { srcCat: 'muze$OTHER', city: 'Antalya', venue: 'Lara', lat: 36.85, lon: 30.85, startsAt: `${day(1 + i)}T10:00`, sourceId: `muze-${i}` })))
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

  it('never compares one seller\'s price for all dates with another seller\'s price for one date', () => {
    const id = eventOf('mobilet', '77')
    expect(eventOf('bubilet', '/istanbul/etkinlik/hamlet')).toBe(id)
    const e = getEvent(id)!
    expect(e.event.saving).toBeNull()
    expect(e.event.priceMin).toBe(900)
    expect(e.offers.filter((o: any) => o.source === 'mobilet').every((o: any) => o.seriesPrice === 1)).toBe(true)
  })

  it('never puts two of one seller\'s halls into one event', () => {
    expect(eventOf('bubilet', '/istanbul/etkinlik/sug-kadikoy')).not.toBe(eventOf('bubilet', '/istanbul/etkinlik/sug-taksim'))
  })

  it('lines up sellers that give different hours for the same show and compares their prices', () => {
    const id = eventOf('biletix', 'bx7')
    expect(eventOf('bubilet', '/istanbul/etkinlik/oi-va-voi')).toBe(id)
    const { event, offers } = getEvent(id)!
    expect(event.sessions).toBe(1)
    expect(event.saving).toBe(200)
    expect(new Set(offers.map((o: any) => o.session))).toEqual(new Set([`${day(14)}T21:00`]))
  })

  it('never counts a price-list minimum as the cheaper side', () => {
    const id = eventOf('bubilet', '/istanbul/etkinlik/nutcracker')
    expect(eventOf('passo', 'nutcracker/1')).toBe(id)
    const { event, offers } = getEvent(id)!
    expect(event.saving).toBeNull()
    expect(offers.find((o: any) => o.source === 'passo')!.listPrice).toBe(1)
  })

  it('joins one seller\'s pages for the dates of one show at one hall', () => {
    expect(eventOf('passo', 'ana/2')).toBe(eventOf('passo', 'ana/1'))
    expect(eventOf('passo', 'ana/3')).not.toBe(eventOf('passo', 'ana/1'))
    expect(getEvent(eventOf('passo', 'ana/1'))!.event.sessions).toBe(2)
  })

  it('leaves season tickets out and repairs coordinates typed without a decimal point', () => {
    expect(db().prepare(`select event_id from listings where event_key = 'kombine/1'`).get()).toEqual({ event_id: null })
    const { event } = getEvent(eventOf('mobilet', '409'))!
    expect(event.lat).toBeCloseTo(40.99, 2)
    expect(event.side).toBe('Anadolu')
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
    expect(r.items.map((e: any) => e.title).sort()).toEqual(['Duman', 'Duman', 'Oi Va Voi', 'Teoman'].sort())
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

  it('reports a seller that has nothing stored, with its last error', () => {
    recordRun('issanat', 'list', 0, false, '404')
    const seller = getStatus().sources.find(s => s.source === 'issanat')!
    expect(seller).toMatchObject({ label: 'İş Sanat', events: 0, lastSeen: null, lastGood: null })
    expect(seller.list).toMatchObject({ ok: 0, note: '404' })
  })

  it('suggests other events of the same kind in the same city, the same show first', () => {
    const { event, similar } = getEvent(eventOf('biletix', 'bx4'))! as { event: any, similar: any[] }
    expect(similar[0].id).toBe(eventOf('bubilet', '/istanbul/etkinlik/kocamin-karisi'))
    expect(similar.every(e => e.cat === event.cat && e.city === event.city && e.id !== event.id && !e.soldOut)).toBe(true)
    const duman = getEvent(eventOf('biletix', 'bx1'))! as { event: any, similar: any[] }
    // Same stage: already listed under "next on this stage".
    expect(duman.similar.map(e => e.id)).not.toContain(eventOf('biletix', 'bx2'))
    expect(duman.nearby.map((e: any) => e.id)).toContain(eventOf('biletix', 'bx2'))
  })

  it('names each hall by its own name, and shares what is known about a hall between sellers', () => {
    const ev = (source: string, key: string) => db().prepare('select venue, venue_slug, city, lat from events where id = ?').get(eventOf(source, key)) as any
    expect(ev('biletix', 'v1').venue).toBe('Dorock XL Kadıköy')
    expect(ev('biletix', 'v2').venue).toMatch(/Wall/)
    expect(ev('biletix', 'v2').venue_slug).toBe(ev('bubilet', '/istanbul/etkinlik/v3').venue_slug)
    expect(ev('biletimgo', 'v4').lat).toBe(40.99)
    expect(ev('bugece', 'v5').city).toBe('İzmir')
    expect(ev('passo', 'v6').city).toBe('İstanbul')
    expect(eventOf('biletix', 'v7')).toBeNull()
  })
})
