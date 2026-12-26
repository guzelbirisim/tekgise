import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, expect, it } from 'vitest'

const file = join(tmpdir(), `tekgise-shows-${process.pid}.db`)
process.env.TEKGISE_DB = file
const { applyDetail, db, recordRun } = await import('../core/db.ts')
const { build } = await import('../core/build.ts')
const { actName } = await import('../core/acts.ts')
const { allArtists, getEvent, paramsFromQuery, searchEvents } = await import('../core/query.ts')

const D = (n: number) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10)
const put = (source: string, key: string, title: string, city: string, n: number, more: object = {}) => applyDetail(source, key, [{ source, sourceId: key, eventKey: key, url: `https://x.test/${key}`, title, startsAt: `${D(n)}T21:00`, venue: `${city} Kültür Merkezi`, city, performers: [], srcCat: 'theatre$ART', priceMin: 100, ...more } as any])
const seen = (source: string, days: number) => db().prepare('update listings set last_seen = ? where source = ?').run(new Date(Date.now() - days * 86400e3).toISOString(), source)
const titles = () => searchEvents({}).items.map(e => e.title)

beforeEach(() => { db().exec('delete from listings; delete from runs; delete from fetches') })
afterAll(() => { db().close(); for (const s of ['', '-wal', '-shm']) rmSync(file + s, { force: true }) })

it('keeps the events of a seller that cannot be reached for two weeks, and says how old they are', () => {
  put('bubilet', 'a', 'Afife', 'Ankara', 20)
  seen('bubilet', 6)
  recordRun('bubilet', 'list', 0, false, '403')
  build()
  expect(titles()).toEqual(['Afife'])
  const offer = (getEvent(String(searchEvents({}).items[0]!.id))!.offers as any[])[0]
  expect(offer.oldSince.slice(0, 10)).toBe(D(-6))
  seen('bubilet', 15)
  build()
  expect(titles()).toEqual([])
})
it('drops what a seller that does answer stopped listing', () => {
  put('bubilet', 'a', 'Afife', 'Ankara', 20)
  seen('bubilet', 6)
  recordRun('bubilet', 'list', 900, true)
  build()
  expect(titles()).toEqual([])
})
it('promises no saving against an old price', () => {
  put('bubilet', 'a', 'Afife', 'Ankara', 20, { priceMin: 300 })
  put('biletix', 'b', 'Afife', 'Ankara', 20, { priceMin: 500 })
  build()
  const saving = () => searchEvents({}).items.map(e => e.saving)
  expect(saving()).toEqual([200])
  expect((getEvent(String(searchEvents({}).items[0]!.id))!.offers as any[]).every(o => o.oldSince === null)).toBe(true)
  seen('bubilet', 3)
  build()
  expect(saving()).toEqual([null])
})
it('gives a tour one place in the popular list, and every stop when asked for', () => {
  for (const [i, city] of ['Ankara', 'Bursa', 'Konya'].entries()) put('biletix', `t${i}`, `Boşanma Teklifi ${city}`, city, 5 + i)
  put('biletix', 'x', 'Afife', 'Ankara', 9)
  build()
  const list = searchEvents(paramsFromQuery({ sirala: 'populer' }))
  expect(list.items.map(e => [String(e.title).slice(0, 5), e.others]).sort()).toEqual([['Afife', 0], ['Boşan', 2]])
  expect([list.total, list.listed, list.pages]).toEqual([4, 2, 1])
  expect(searchEvents({ sort: 'popular', size: 1, page: 2 }).items).toHaveLength(1)
  expect(searchEvents({ sort: 'popular', cities: ['Bursa'] }).items.map(e => e.others)).toEqual([0])
  expect(searchEvents({ sort: 'popular', to: D(6) }).items.map(e => e.others)).toEqual([1])
  expect(searchEvents({ sort: 'popular', q: 'boşanma' }).items).toHaveLength(3)
  expect(searchEvents({}).items).toHaveLength(4)
})
it('tells acts from halls, fairs, plays and show names', () => {
  const known = (n: string) => ['Yalın', 'Meksika Açmazı'].includes(n)
  for (const [raw, act] of [['Kemal Ayça StandUp', 'Kemal Ayça'], ['İlker Gümüşoluk Stand Up', 'İlker Gümüşoluk'], ['Pinhani Akustik', 'Pinhani'], ['Sefa Doğanay Show', 'Sefa Doğanay'], ['Azize Show', 'Azize Show'], ['Yusuf Demirkıran Tek kişilik Stand Up', 'Yusuf Demirkıran'],
    ['Yalın - Bir Büyülü Gece', 'Yalın'], ['Kobra - Murat', 'Kobra - Murat'], ['HiraiZerdüş -', 'HiraiZerdüş'], ['Güncel Günsel Artıktay', 'Güncel Gürsel Artıktay'], ['Myles Kennedy & The Conspirators', 'Myles Kennedy & The Conspirators'],
    ['Zorlu PSM Turkcell Platinum', null], ['Bosphorus Boat Show Kara Fuarı', null], ['Aşkı Memnu', null], ['G-POL', 'G-POL'], ['CRUSH', 'CRUSH']] as const) expect(actName(raw, known), raw).toBe(act)
  put('biletix', 'k', 'Gece Kahkahası', 'Ankara', 5, { performers: ['Kemal Ayça StandUp'], srcCat: 'standup' })
  put('biletix', 'l', 'Başka Gece', 'Bursa', 6, { performers: ['Kemal Ayça'], srcCat: 'standup' })
  build()
  expect(allArtists().map(a => [a.name, a.events])).toEqual([['Kemal Ayça', 2]])
})
