// Sellers that limit how much they answer are read a few pages at a time, all day, instead of in one run at 05:00.
//
// What to fetch: events we have nothing for, then the ones whose turn it is; a show this week is checked every day, one
// in April every ten days. How fast: the gap between requests grows when the seller refuses (429 or 403) and slowly
// shrinks again while it does not. After a refusal the seller is left alone for an hour, then two, then four.
import { build } from './build.ts'
import type { Connector } from './connectors.ts'
import { applyDetail, db, recordRun } from './db.ts'
import { HttpError, setPace } from './http.ts'
import { CONNECTORS, fetchDetail, isRefreshing, log } from './ingest.ts'
import { nowLocal } from './text.ts'

const HOUR = 3600e3
const BATCH = 60
const GAP = { first: 4000, min: 2000, max: 15000 }
const REBUILD_AFTER = 6 * HOUR

interface Pace { gap: number, until: number, strikes: number }

const getMeta = (key: string) => (db().prepare('select value from meta where key = ?').get(key) as { value: string } | undefined)?.value
const setMeta = (key: string, value: string) => db().prepare('insert or replace into meta (key, value) values (?, ?)').run(key, value)
export const paceOf = (source: string): Pace => JSON.parse(getMeta(`pace:${source}`) ?? 'null') ?? { gap: GAP.first, until: 0, strikes: 0 }

/** Hours a page stays fresh, by how soon its next session is. */
const freshFor = (days: number) => (days <= 3 ? 20 : days <= 14 ? 72 : days <= 30 ? 120 : 240)

/** The pages to fetch now. A third of the batch is kept for re-checks, so a long list of new events cannot starve them. */
export function dueQueue(source: string, max: number): string[] {
  const today = nowLocal().slice(0, 10), now = Date.now()
  const rows = db().prepare(`select f.event_key as key, f.fetched_at as at, f.ok, count(l.id) as stored, min(case when substr(l.starts_at, 1, 10) >= ? then substr(l.starts_at, 1, 10) end) as next
    from fetches f left join listings l on l.source = f.source and l.event_key = f.event_key where f.source = ? group by f.event_key`).all(today, source) as { key: string, at: string | null, ok: number | null, stored: number, next: string | null }[]
  const missing: string[] = [], again: { key: string, late: number }[] = []
  for (const r of rows) {
    const age = r.at ? (now - Date.parse(r.at)) / HOUR : Infinity
    if (!r.stored) { if (age > 20) missing.push(r.key); continue }
    const late = age / (!r.ok ? 20 : r.next ? freshFor((Date.parse(r.next) - Date.parse(today)) / (24 * HOUR)) : 72)
    if (late > 1) again.push({ key: r.key, late })
  }
  again.sort((a, b) => b.late - a.late)
  const checks = again.slice(0, Math.max(Math.floor(max / 3), max - missing.length)).map(r => r.key)
  return [...missing.slice(0, max - checks.length), ...checks]
}

async function batch(c: Connector) {
  const pace = paceOf(c.source)
  if (Date.now() < pace.until) return { waiting: new Date(pace.until).toISOString() }
  const queue = dueQueue(c.source, BATCH)
  if (!queue.length) return { done: 0 }
  setPace(c.trickle!, pace.gap)
  let done = 0, empty = 0, failed = 0, streak = 0, refused: HttpError | undefined
  for (const key of queue) {
    try {
      const rows = await fetchDetail(c, key)
      applyDetail(c.source, key, rows, rows.length > 0)
      if (!rows.length) empty++
      done++
      streak = 0
    }
    catch (e: any) {
      // A refusal says nothing about this page, so it keeps its place in the queue.
      if (e.status === 429 || e.status === 403) { refused = e; break }
      applyDetail(c.source, key, [], false)
      failed++
      if (e.status !== 404 && ++streak >= 3) break
    }
  }
  if (refused) {
    pace.strikes++
    pace.gap = Math.min(GAP.max, Math.round(pace.gap * 1.5))
    pace.until = Date.now() + Math.max((refused.retryAfter ?? 0) * 1000, Math.min(24, 2 ** (pace.strikes - 1)) * HOUR)
  }
  else if (done >= BATCH / 3) {
    pace.strikes = 0
    pace.gap = Math.max(GAP.min, Math.round(pace.gap * 0.97))
  }
  setMeta(`pace:${c.source}`, JSON.stringify(pace))
  // Being told to wait is normal here. It is a problem only when nothing has come through for a day.
  const last = (db().prepare('select max(fetched_at) as at from fetches where source = ? and ok = 1').get(c.source) as { at: string | null }).at
  const stuck = !last || Date.now() - Date.parse(last) > 24 * HOUR
  const note = [refused && `${refused.status}: ${new Date(pace.until).toISOString()} sonrasını bekliyor`, (empty || failed) && `${empty} boş, ${failed} hatalı`].filter(Boolean).join('; ')
  recordRun(c.source, 'detail', done, !stuck, note || undefined)
  return { done, empty, failed, gap: pace.gap, refused: refused?.status }
}

let busy = false

/** One small batch for every seller that is read this way. The server calls it every 20 minutes. */
export async function trickle() {
  if (busy || isRefreshing()) return { skipped: true }
  busy = true
  try {
    const result: Record<string, unknown> = {}
    let done = 0
    for (const c of CONNECTORS.filter(c => c.trickle)) {
      const r = await batch(c)
      done += r.done ?? 0
      result[c.source] = r
      log(c.label, 'trickle', JSON.stringify(r))
    }
    if (done) setMeta('trickled', '1')
    // A rebuild holds the site up for some seconds, so the new pages wait for a few of them to gather.
    const built = getMeta('built_at')
    if (getMeta('trickled') === '1' && !isRefreshing() && (!built || Date.now() - Date.parse(built) > REBUILD_AFTER)) {
      log('built', build({ record: false }))
      setMeta('trickled', '0')
    }
    return result
  }
  finally { busy = false }
}
