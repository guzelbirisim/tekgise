// What visitors keep (saved events, alarms, their profile) and the limits on it, in a throwaway database.
import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, beforeEach, expect, it } from 'vitest'
import type { Listing } from '../core/db.ts'

const file = join(tmpdir(), `tekgise-profile-${process.pid}.db`)
// A database from before calendars had a code of their own.
const old = new DatabaseSync(file)
old.exec(`create table profiles (id text primary key, code text unique not null, created_at text not null); insert into profiles values ('eski', 'ABCDEFGH', '2026-01-01')`)
old.close()
process.env.TEKGISE_DB = file
const { applyDetail, db } = await import('../core/db.ts')
const { build } = await import('../core/build.ts')
const { movedPath } = await import('../core/addresses.ts')
const { ensureProfile, findProfile, linkDevice, pruneProfiles, savedIds, saveEvent, unsaveEvent } = await import('../core/profile.ts')
const { allArtists, createAlert, eventsById, paramsFromQuery, searchEvents, suggest } = await import('../core/query.ts')
const migrated = { ...db().prepare('select code, feed from profiles').get() } as { code: string, feed: string }

const day = (offset: number) => new Date(Date.now() + offset * 86400e3).toISOString().slice(0, 10)
const put = (source: string, key: string, title: string, over: Partial<Listing> = {}) => applyDetail(source, key, [{ source, sourceId: key, eventKey: key, url: `https://${source}.test/${key}`, title, startsAt: `${day(10)}T21:00`, venue: 'JJ Arena Ataşehir', city: 'İstanbul', lat: 40.9975, lon: 29.1003, priceMin: 1000, srcCat: source === 'biletix' ? 'rock$MUSIC' : 'Konser', performers: [], ...over }])
const idAt = (key: string) => (db().prepare('select event_id from listings where event_key = ?').get(key) as any).event_id as string

beforeEach(() => {
  for (const { name } of db().prepare(`select name from sqlite_master where type = 'table' and name not like 'events_fts_%' and name not like 'sqlite_%'`).all() as { name: string }[]) db().exec(`delete from ${name}`)
})
afterAll(() => { db().close(); for (const end of ['', '-wal', '-shm']) rmSync(file + end, { force: true }) })

it('gives calendars a code that is not the link code, and replaces link codes already handed out', () => {
  expect(migrated.code).not.toBe('ABCDEFGH')
  expect(migrated.feed).toHaveLength(24)
  ensureProfile('a'); ensureProfile('b')
  const a = findProfile('a')!
  expect(linkDevice('b', a.feed)).toBeNull()
  expect(linkDevice('b', a.code)).toBe('a')
})

it('shows every saved event, however many', () => {
  for (let i = 0; i < 130; i++) put('biletix', `k${i}`, `Oyun ${i} Numara${i}`, { startsAt: `${day(5 + i)}T20:00` })
  build()
  for (const { id } of db().prepare('select id from events').all() as { id: string }[]) saveEvent('a', id)
  const n = savedIds('a').length
  expect(n).toBeGreaterThan(120)
  expect(eventsById(savedIds('a'))).toHaveLength(n)
  expect(eventsById([])).toEqual([])
})

it('a saved event follows a merge even when the entry it was saved by is gone', () => {
  put('biletix', 'a1', 'Teoman'); build()
  put('bubilet', 'b1', 'Teoman', { startsAt: `${day(40)}T21:00`, venue: 'Dorock XL', lat: 40.99, lon: 29.02 }); build()
  const kept = idAt('a1'), gone = idAt('b1')
  expect(gone).not.toBe(kept)
  saveEvent('a', gone)
  put('bubilet', 'b1', 'Teoman'); build()
  expect(idAt('b1')).toBe(kept)
  expect(savedIds('a')).toEqual([kept])
  unsaveEvent('a', gone)
  expect(savedIds('a')).toEqual([])
})

it('limits alarms to ones that filter something, and to fifty', () => {
  expect(createAlert('a', 'x', { foo: 1 }, '/')).toBe('invalid')
  expect(createAlert('a', 'x', { q: '  ' }, '/')).toBe('invalid')
  expect(createAlert('a', 'x', { q: 'a'.repeat(5000) }, '/')).toBe('invalid')
  for (let i = 0; i < 50; i++) expect(createAlert('a', 'x', { q: `k${i}` }, '//evil.test')).toMatchObject({ existed: false })
  expect(createAlert('a', 'x', { q: 'bir daha' }, '/')).toBe('full')
  expect(createAlert('a', 'x', { q: 'k1' }, '/')).toMatchObject({ existed: true })
  expect(db().prepare('select distinct link from alerts').all().map(r => r.link)).toEqual(['/'])
})

it('drops old profiles that kept nothing', () => {
  for (const id of ['bos', 'alarmli', 'yeni']) ensureProfile(id)
  createAlert('alarmli', 'x', { q: 'duman' }, '/')
  db().exec(`update profiles set created_at = '2026-01-01' where id != 'yeni'`)
  expect(pruneProfiles()).toBe(1)
  expect(findProfile('bos')).toBeNull()
  expect(findProfile('alarmli')).not.toBeNull()
})

it('survives a very long search', () => {
  const long = 'a '.repeat(5000)
  expect(suggest(long).events).toEqual([])
  expect(searchEvents(paramsFromQuery({ q: long })).total).toBe(0)
})

it('names artists without what sellers add, and organisers not at all', () => {
  put('biletix', 't1', 'Ayna', { performers: ['Ayna Türkiye Turnesi'] })
  put('biletix', 't2', 'Mozaik Lamba Atölyesi', { performers: ['Anka Sanat Evi'], srcCat: 'Workshop', startsAt: `${day(12)}T12:00` })
  put('biletix', 't3', 'Cumhurbaşkanlığı Senfoni Orkestrası Üyelik Programı')
  put('biletix', 't4', 'Transfer - Aspendos Balon Turu')
  build()
  expect(allArtists().map(a => a.name)).toEqual(['Ayna'])
  expect(movedPath('/sanatci/ayna-turkiye-turnesi')).toBe('/sanatci/ayna')
  expect(movedPath('/sanatci/ayna')).toBeNull()
  expect((db().prepare('select count(*) as n from events').get() as any).n).toBe(2)
})
