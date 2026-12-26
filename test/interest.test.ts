import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'

const file = join(tmpdir(), `tekgise-interest-${process.pid}.db`)
process.env.TEKGISE_DB = file
const { applyDetail, db } = await import('../core/db.ts')
const { build } = await import('../core/build.ts')
const { famePoints, moveInterest, noteInterest } = await import('../core/interest.ts')
const { allArtists, searchEvents, topArtists, topVenues } = await import('../core/query.ts')
const { getHome } = await import('../core/extras.ts')

const D = (n: number) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10)
const put = (source: string, key: string, title: string, city: string, n: number) => applyDetail(source, key, [{ source, sourceId: key, eventKey: key, url: `https://x.test/${key}`, title, startsAt: `${D(n)}T21:00`, venue: `${city} Sahnesi`, city, performers: [title], srcCat: 'rock$MUSIC', image: 'https://x.test/a.jpg', priceMin: 100 } as any])
const idOf = (key: string) => (db().prepare('select event_id as id from listings where event_key = ?').get(key) as { id: string }).id
const who = (n: number, agent = 'Firefox') => ({ address: `10.0.0.${n}`, agent })
const total = (id: string) => ({ ...db().prepare('select sum(opens) as opens, sum(tickets) as tickets from interest where id = ?').get(id) as object })

beforeAll(() => {
  put('biletix', 'a', 'Duman', 'Ankara', 9); put('biletix', 'b', 'Teoman', 'Ankara', 5); put('biletix', 'c', 'Teoman', 'Bursa', 6); put('biletix', 'd', 'Teoman', 'Konya', 7)
  build()
})
afterAll(() => { db().close(); for (const s of ['', '-wal', '-shm']) rmSync(file + s, { force: true }) })

it('counts a visitor once a day for the same thing', () => {
  const id = idOf('a')
  expect(noteInterest(who(1), 'event', id, 'open')).toBe(true)
  expect(noteInterest(who(1), 'event', id, 'open')).toBe(false)
  expect(noteInterest(who(1), 'event', id, 'ticket')).toBe(true)
  expect(noteInterest(who(2), 'event', id, 'open')).toBe(true)
  expect(total(id)).toEqual({ opens: 2, tickets: 1 })
})
it('keeps one connection from deciding', () => {
  const id = idOf('b')
  const counted = Array.from({ length: 50 }, (_, i) => noteInterest(who(9, `agent ${i}`), 'event', id, 'open')).filter(Boolean).length
  expect(counted).toBe(5)
})
it('ignores what does not exist or makes no sense', () => {
  for (const [kind, id, what] of [['event', 'nope', 'open'], ['x', idOf('a'), 'open'], ['event', idOf('a'), 'buy'], ['artist', 'duman', 'ticket'], ['event', { a: 1 }, 'open']]) expect(noteInterest(who(3), kind, id, what)).toBe(false)
})
it('puts what visitors open first, and gives an act one place on the shelf', () => {
  for (let i = 20; i < 40; i++) noteInterest(who(i), 'event', idOf('a'), 'ticket')
  build()
  expect(searchEvents({ sort: 'popular' }).items[0]!.title).toBe('Duman')
  expect(getHome([]).popular.map(e => e.title)).toEqual(['Duman', 'Teoman'])
})
it('forgets: old interest weighs less than new', () => {
  const a = idOf('a')
  const now = () => (db().prepare('select popularity as p from events where id = ?').get(a) as { p: number }).p
  const before = now()
  db().prepare('update interest set day = ? where id = ?').run(D(-56), a)
  build()
  expect(now()).toBeLessThan(before / 8)
})
it('takes the count along when an address changes', () => {
  const before = total(idOf('a')) as { opens: number, tickets: number }
  moveInterest(db(), 'event', idOf('a'), 'moved')
  expect(total('moved')).toEqual(before)
  expect(total(idOf('a'))).toEqual({ opens: null, tickets: null })
})
it('stores nothing about the visitor', () => {
  expect((db().prepare(`select name from pragma_table_info('interest')`).all() as { name: string }[]).map(c => c.name)).toEqual(['kind', 'id', 'day', 'opens', 'tickets', 'saves'])
})
it('gives known acts a head start that visitors can overtake', () => {
  expect([undefined, 0, 30].map(famePoints)).toEqual([0, 0, 0])
  expect(famePoints(1000)).toBeGreaterThan(famePoints(100))
  expect(famePoints(10_000_000)).toBe(10)
})
it('holds saves to the same limit, however many browsers one connection pretends to be', () => {
  const save = (n: number) => noteInterest(who(77, `browser ${n}`), 'artist', 'teoman', 'save')
  expect(Array.from({ length: 60 }, (_, i) => save(i)).filter(Boolean).length).toBe(5)
  // Rows written straight to the lists of saved events and alerts carry no weight of their own.
  build()
  const rank = () => (db().prepare(`select popularity as p from artists where slug = 'duman'`).get() as { p: number }).p
  const before = rank()
  for (let i = 0; i < 50; i++) db().prepare('insert into alerts (device, label, query, link, created_at, seen_at) values (?, ?, ?, ?, ?, ?)').run(`d${i}`, 'x', '{"sanatci":"duman"}', '/', '', '')
  build()
  expect(rank()).toBeLessThanOrEqual(before)
})
it('puts artists and venues forward with their own poster and what comes next', () => {
  const act = (key: string, title: string, n: number, performers: string[], image: string) => applyDetail('biletix', key, [{ source: 'biletix', sourceId: key, eventKey: key, url: `https://x.test/${key}`, title, startsAt: `${D(n)}T21:00`, venue: 'Park Orman', city: 'İzmir', performers, srcCat: 'rock$MUSIC', image, priceMin: 100 } as any])
  act('fest', 'Yaz Şenliği', 2, ['Mor ve Ötesi', 'Pinhani', 'Redd'], 'https://x.test/festival.jpg')
  act('own', 'Mor ve Ötesi', 8, ['Mor ve Ötesi'], 'https://x.test/mor.jpg')
  build()
  const top = topArtists('konser')
  const mor = top.find(a => a.name === 'Mor ve Ötesi')!
  expect(mor.image).toBe('https://x.test/mor.jpg')
  expect(mor.next.startsAt.slice(0, 10)).toBe(D(2))
  expect(new Set(top.map(a => a.image)).size).toBe(top.length)
  expect(topArtists('spor')).toEqual([])
  expect(allArtists().every(a => a.cat === 'konser')).toBe(true)
  expect(topVenues('İzmir').map(v => [v.name, v.next.title])).toEqual([['Park Orman', 'Yaz Şenliği']])
  expect(topVenues(null).length).toBeGreaterThan(1)
})
