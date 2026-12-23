import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

const file = join(tmpdir(), `tekgise-prices-${process.pid}.db`)
process.env.TEKGISE_DB = file
const { applyDetail, db } = await import('../core/db.ts')
const { build } = await import('../core/build.ts')
const { cheapestOverTime, logPrices, priceHistory } = await import('../core/prices.ts')
const { addReport, closeReports, listReports, openReports } = await import('../core/reports.ts')
afterAll(() => { db().close(); for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true }) })

const D = new Date(Date.now() + 10 * 86400e3).toISOString().slice(0, 10)
const put = (source: string, priceMin: number, over = {}) => applyDetail(source, 'k', [{ source, sourceId: 'k', eventKey: 'k', url: 'https://x.test/k', title: 'Duman', startsAt: `${D}T21:00`, venue: 'JJ Arena', city: 'İstanbul', lat: 41, lon: 29, priceMin, srcCat: 'rock$MUSIC', ...over }])
const id = () => (db().prepare('select id from events').get() as any).id as string
const T = (n: number) => new Date(Date.now() + n * 60e3).toISOString()

describe('price history', () => {
  it('follows the cheapest seller, with a gap while everything is sold out', () => {
    const p = (source: string, price: number | null, at: string) => ({ source, price, at })
    expect(cheapestOverTime([p('a', 500, '1'), p('b', 600, '2'), p('a', null, '3'), p('b', null, '4'), p('a', 700, '5')]).map(s => [s.at, s.price, s.source]))
      .toEqual([['1', 500, 'a'], ['3', 600, 'b'], ['4', null, null], ['5', 700, 'a']])
  })
  it('notes a price only when it changes, and leaves out prices that are not for this date', () => {
    put('biletix', 1000); put('passo', 100); build()
    expect(priceHistory(id())).toEqual([])
    expect(logPrices(T(1))).toBe(0)
    put('biletix', 800)
    expect(logPrices(T(2))).toBe(1)
    put('biletix', 800, { soldOut: true })
    expect(logPrices(T(3))).toBe(1)
    expect(logPrices(T(4))).toBe(0)
    expect(priceHistory(id()).map(h => h.steps.map(s => s.price))).toEqual([[1000, 800, null]])
    expect(db().prepare("select count(*) as n from price_log where source = 'passo'").get()).toEqual({ n: 0 })
  })
})

describe('reports from visitors', () => {
  it('takes only known kinds about known events, one of each per visitor', () => {
    expect(addReport('p1', 'nope', 'fiyat', '')).toBe('missing')
    expect(addReport('p1', id(), 'x', '')).toBe('invalid')
    expect(addReport('p1', id(), 'diger', '  ')).toBe('invalid')
    expect(addReport('p1', id(), 'fiyat', { a: 1 })).toBe('invalid')
    expect(addReport('p1', id(), 'fiyat', 'ilk')).toBe('ok')
    expect(addReport('p1', id(), 'fiyat', `900\u0000 TL\u202e${'x'.repeat(500)}`)).toBe('ok')
    expect(addReport('p2', id(), 'tarih', null)).toBe('ok')
    const [r] = listReports()
    expect(r!.reports).toHaveLength(2)
    const note = r!.reports.find(x => x.kind === 'fiyat')!.note!
    expect(note).toHaveLength(300)
    expect(note).not.toMatch(/[\u0000\u202e]/)
    expect(openReports()).toBe(1)
    expect(closeReports(id())).toBe(2)
    expect(listReports()).toEqual([])
  })
  it('stops one visitor after ten a day', () => {
    const add = db().prepare('insert into reports (event_id, kind, profile, title, at) values (?, ?, ?, ?, ?)')
    for (let i = 0; i < 10; i++) add.run(`e${i}`, 'fiyat', 'p3', 't', new Date().toISOString())
    expect(addReport('p3', id(), 'fiyat', '')).toBe('limit')
    expect(addReport('p4', id(), 'fiyat', '')).toBe('ok')
  })
})
