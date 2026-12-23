import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const file = join(tmpdir(), `tekgise-geocode-${process.pid}.db`)
process.env.TEKGISE_DB = file
const { applyDetail, db } = await import('../core/db.ts')
const { build } = await import('../core/build.ts')
const { geocode, isAddress, isHall, streetQueries, streetQuery } = await import('../core/geocode.ts')

const bigudi = { name: 'Bigudi Club', city: 'İstanbul', address: 'Bekar Sokak No: 23 - Taksim - Beyoğlu / İstanbul' }
const poi = { lat: '41.0365', lon: '28.9830', name: 'Bigudi Club', category: 'amenity', type: 'nightclub', display_name: 'Bigudi Club, 23, Bekar Sokak, Beyoğlu, İstanbul, Marmara Bölgesi, 34435, Türkiye' }
const street = { lat: '41.036', lon: '28.983', name: 'Bekar Sokak', category: 'highway', type: 'residential', display_name: 'Bekar Sokak, Beyoğlu, İstanbul, Marmara Bölgesi, 34435, Türkiye', boundingbox: ['41.0355', '41.0368', '28.9825', '28.9840'] }

describe('reading answers', () => {
  it('turns a seller address into a street search', () => {
    expect(streetQuery(bigudi.address, 'İstanbul')).toBe('Bekar Sokak 23, Beyoğlu, İstanbul')
    expect(streetQuery('Kazımdirik Mahallesi 372/32 Sokak - Bornova / İzmir', 'İzmir')).toBe('372/32 Sokak, Bornova, İzmir')
    expect(streetQuery('Mimar Sinan Mahallesi Selamiali Efendi Caddesi No: 67A - Üsküdar / İstanbul', 'İstanbul')).toBe('Selamiali Efendi Caddesi 67, Üsküdar, İstanbul')
    expect(streetQuery('Merkez / Konya', 'Konya')).toBeNull()
  })
  it('also tries the other spelling of a named street', () => {
    expect(streetQueries('Meşrutiyet Mahallesi Konur Sokak No: 33 - Çankaya / Ankara', 'Ankara')).toEqual(['Konur Sokak 33, Çankaya, Ankara', 'Konur Sokağı, Çankaya, Ankara'])
    expect(streetQueries('Aksoy Mahallesi 1756. Sokak No: 13 - Karşıyaka / İzmir', 'İzmir')).toHaveLength(1)
    expect(streetQueries('Kadırgalar Caddesi No: 1 - Beşiktaş / İstanbul', 'İstanbul')).toHaveLength(1)
  })
  it('accepts the hall only by name, city and district', () => {
    expect(isHall(poi, bigudi)).toBe(true)
    expect(isHall({ ...poi, name: 'Bigudi Kuaför Salonu Plus' }, bigudi)).toBe(false)
    expect(isHall({ ...poi, display_name: 'Bigudi Club, Kadıköy, İstanbul, Türkiye' }, bigudi)).toBe(false)
    expect(isHall({ ...poi, display_name: 'Bigudi Club, Çankaya, Ankara, Türkiye', lat: '39.9', lon: '32.8' }, bigudi)).toBe(false)
    expect(isHall(street, { ...bigudi, name: 'Bekar Sokak' })).toBe(false)
  })
  it('accepts a short street, not an avenue or a neighbourhood', () => {
    expect(isAddress(street, bigudi)).toBe(true)
    expect(isAddress({ ...street, boundingbox: ['41.00', '41.05', '28.95', '29.00'] }, bigudi)).toBe(false)
    expect(isAddress({ ...street, name: 'Muallim Naci Caddesi' }, bigudi)).toBe(false)
    expect(isAddress({ ...street, category: 'boundary', type: 'administrative' }, bigudi)).toBe(false)
  })
})

describe('geocode', () => {
  beforeEach(() => {
    process.env.TEKGISE_GEOCODER = 'https://geo.test'
    const startsAt = `${new Date(Date.now() + 9 * 86400e3).toISOString().slice(0, 10)}T21:00`
    applyDetail('biletimgo', '1', [{ source: 'biletimgo', sourceId: '1', eventKey: '1', url: 'https://x.test', title: 'Bir Gece', startsAt, venue: bigudi.name, city: bigudi.city, address: bigudi.address }])
    build()
  })
  afterEach(() => { vi.unstubAllGlobals(); db().exec(`delete from geocodes; delete from meta where key = 'geocode:until'`) })
  afterAll(() => { delete process.env.TEKGISE_GEOCODER; db().close(); for (const s of ['', '-wal', '-shm']) rmSync(file + s, { force: true }) })
  const at = () => (db().prepare('select lat from events').get() as any).lat

  it('falls back to the street, stores the answer, asks once, and puts the event on the map', async () => {
    const ask = vi.fn(async (url: string) => Response.json(url.includes('Bigudi') ? [] : [street]))
    vi.stubGlobal('fetch', ask)
    expect(at()).toBeNull()
    expect(await geocode(0)).toEqual({ asked: 2, found: 1 })
    expect((ask.mock.calls[0] as any)[1].headers['user-agent']).toMatch(/^Tekgise/)
    expect(await geocode(0)).toBeUndefined()
    build()
    expect(at()).toBe(41.036)
    expect(ask).toHaveBeenCalledTimes(2)
  })
  it('reads an answer before pausing, so the time limit cannot cut it off', async () => {
    const answers: Response[] = []
    vi.stubGlobal('fetch', vi.fn(async () => { answers.push(Response.json([poi])); return answers[0] }))
    const run = geocode(200)
    await new Promise(r => setTimeout(r, 80))
    expect(answers[0]!.bodyUsed).toBe(true)
    expect(await run).toEqual({ asked: 1, found: 1 })
  })
  it('remembers what was not found', async () => {
    const ask = vi.fn(async () => Response.json([]))
    vi.stubGlobal('fetch', ask)
    await geocode(0); await geocode(0)
    expect(ask).toHaveBeenCalledTimes(3)
  })
  it('stops for a day when refused, and is off without a setting', async () => {
    const ask = vi.fn(async () => new Response('', { status: 429 }))
    vi.stubGlobal('fetch', ask)
    await geocode(0); await geocode(0)
    expect(ask).toHaveBeenCalledTimes(1)
    db().exec(`delete from meta where key = 'geocode:until'`)
    delete process.env.TEKGISE_GEOCODER
    await geocode(0)
    expect(ask).toHaveBeenCalledTimes(1)
  })
})
