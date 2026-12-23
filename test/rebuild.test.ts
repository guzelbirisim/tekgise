// Rebuilding on its own thread, against a throwaway database.
import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, expect, it, vi } from 'vitest'

const file = join(tmpdir(), `tekgise-rebuild-${process.pid}.db`)
process.env.TEKGISE_DB = file
const { applyDetail, db } = await import('../core/db.ts')
const { rebuild, settled, writable } = await import('../core/rebuild.ts')
afterAll(() => { db().close(); for (const end of ['', '-wal', '-shm']) rmSync(file + end, { force: true }) })

const day = new Date(Date.now() + 10 * 86400e3).toISOString().slice(0, 10)
for (let i = 0; i < 300; i++) applyDetail('biletix', `k${i}`, [{ source: 'biletix', sourceId: `k${i}`, eventKey: `k${i}`, url: 'https://biletix.test', title: `Oyun Numara${i}`, startsAt: `${day}T20:00`, venue: `Salon ${i}`, city: 'Ankara', srcCat: 'Tiyatro' }])
const events = () => (db().prepare('select count(*) as n from events').get() as { n: number }).n

it('leaves this thread free, stores the events, and lets others write again', async () => {
  const failed = vi.spyOn(console, 'error')
  let ticks = 0
  const timer = setInterval(() => { ticks++ }, 5)
  const order: string[] = []
  const first = rebuild({ record: false }).then((r) => { order.push('first'); return r })
  const second = rebuild().then(() => { order.push('second') })
  const quiet = settled().then(() => { order.push('settled') })
  expect((await first).events).toBe(300)
  await Promise.all([second, quiet])
  clearInterval(timer)
  expect(order).toEqual(['first', 'second', 'settled'])
  expect(events()).toBe(300)
  expect(ticks).toBeGreaterThan(5)
  expect(failed).not.toHaveBeenCalled()
  await writable()
  db().prepare(`insert into meta (key, value) values ('x', 'y')`).run()
})

it('rebuilds here when the thread cannot start', async () => {
  const cwd = vi.spyOn(process, 'cwd').mockReturnValue(tmpdir())
  expect((await rebuild()).events).toBe(300)
  cwd.mockRestore()
})
