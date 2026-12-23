// Sellers that limit how much they answer are read all day, as fast as they allow, instead of in one run at 05:00.
//
// What to fetch: events we have nothing for, then the ones whose turn it is; a show this week is checked every day, one
// in April every ten days. How fast: requests come closer together while the seller answers. After a 429 we wait until it
// answers again; the pages read since the last time, divided by all that time including the wait, is the pace it really
// allows. We go on at that pace and speed up from it, slowly at first. A 403 is a block, not a limit: leave for hours.
import type { Connector } from './connectors.ts'
import { applyDetail, db, recordRun } from './db.ts'
import { HttpError, setPace } from './http.ts'
import { CONNECTORS, fetchDetail, isRefreshing, log } from './ingest.ts'
import { rebuild, settled } from './rebuild.ts'
import { nowLocal } from './text.ts'

const HOUR = 3600e3
const MINUTE = 60e3
const BATCH = 60
/** Milliseconds between requests. The minimum is the pace every other seller gets. */
const GAP = { first: 1000, min: 450, max: 15000 }
/** Clean answers before the pace changes. */
const STEP = 25
const RUN_FOR = 20 * MINUTE
/** The longest we stay away, whatever the seller's Retry-After says; a nonsense value must not end the reading for good. */
const MAX_WAIT = 24 * HOUR

interface Pace {
  gap: number
  until: number
  /** Refusals since it last answered for a while. */
  strikes: number
  /** Clean stretches since the pace was last measured; -1 while it never was. */
  steps: number
  /** Pages read, and since when, for the next measurement. */
  pages: number
  from: number
}

const getMeta = (key: string) => (db().prepare('select value from meta where key = ?').get(key) as { value: string } | undefined)?.value
const setMeta = (key: string, value: string) => db().prepare('insert or replace into meta (key, value) values (?, ?)').run(key, value)
export function paceOf(source: string): Pace {
  const pace: Pace = { gap: GAP.first, until: 0, strikes: 0, steps: -1, pages: 0, from: Date.now(), ...JSON.parse(getMeta(`pace:${source}`) ?? '{}') }
  return { ...pace, until: Math.min(pace.until || 0, Date.now() + MAX_WAIT) }
}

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

const clamp = (gap: number) => Math.min(GAP.max, Math.max(GAP.min, gap))

/** After STEP clean answers. */
export function answered(pace: Pace): Pace {
  const now = Date.now(), pages = pace.pages + STEP
  // It answers again after a refusal: now we know what it allows.
  if (pace.strikes) return { ...pace, strikes: 0, steps: 0, gap: clamp(Math.max(pace.gap, (now - pace.from) / pages)), pages: 0, from: now }
  // Close to a measured pace small steps; the longer it goes well, the bigger.
  const factor = pace.steps < 0 ? 0.9 : pace.steps < 20 ? 0.995 : pace.steps < 60 ? 0.99 : 0.97
  return { ...pace, steps: pace.steps + (pace.steps < 0 ? 0 : 1), gap: clamp(pace.gap * factor), pages }
}

/** After a refusal, with `clean` answers since the last call of either function. It is asked again after 1, 2, 3, 4 and then every 5 minutes; after an hour of that the waits double. */
export function refusedAt(pace: Pace, status: number, clean: number, retryAfter = 0): Pace {
  const strikes = pace.strikes + 1
  const wait = status === 429 ? (strikes <= 15 ? Math.min(5, strikes) : 5 * 2 ** (strikes - 15)) * MINUTE : 2 ** (strikes - 1) * HOUR
  return { ...pace, strikes, steps: 0, pages: pace.pages + clean, until: Date.now() + Math.min(MAX_WAIT, Math.max(retryAfter * 1000, wait)) }
}

const lastRun = new Map<string, number>(), lastEnd = new Map<string, number>()

async function read(c: Connector) {
  let pace = paceOf(c.source)
  if (Date.now() < pace.until) return
  const started = Date.now()
  let queue = dueQueue(c.source, BATCH)
  // A page or two falling due is not worth a run of its own; let some gather.
  if (!queue.length || (queue.length < STEP && started - (lastRun.get(c.source) ?? 0) < 30 * MINUTE)) return
  lastRun.set(c.source, started)
  // Time spent with nothing to do is not time the seller made us wait.
  if (!pace.strikes && started - (lastEnd.get(c.source) ?? 0) > 3 * MINUTE) pace = { ...pace, pages: 0, from: started }
  const save = () => { setMeta(`pace:${c.source}`, JSON.stringify(pace)); setPace(c.trickle!, pace.gap) }
  save()
  let done = 0, empty = 0, failed = 0, streak = 0, clean = 0, refused = 0
  while (queue.length && !refused && streak < 3 && Date.now() - started < RUN_FOR) {
    for (const key of queue) {
      try {
        const rows = await fetchDetail(c, key)
        applyDetail(c.source, key, rows, rows.length > 0)
        if (!rows.length) empty++
        done++
        streak = 0
        if (++clean === STEP) { pace = answered(pace); clean = 0; save() }
      }
      catch (e: any) {
        // A refusal says nothing about this page, so it keeps its place in the queue.
        if (e.status === 429 || e.status === 403) {
          refused = e.status
          pace = refusedAt(pace, e.status, clean, e.retryAfter)
          save()
          break
        }
        applyDetail(c.source, key, [], false)
        failed++
        if (e.status !== 404 && ++streak >= 3) break
      }
    }
    if (!refused && streak < 3) queue = dueQueue(c.source, BATCH)
  }
  lastEnd.set(c.source, Date.now())
  // Being told to wait is normal here. It is a problem only when nothing has come through for a day.
  const last = (db().prepare('select max(fetched_at) as at from fetches where source = ? and ok = 1').get(c.source) as { at: string | null }).at
  const stuck = !last || Date.now() - Date.parse(last) > 24 * HOUR
  const note = [refused && `${refused}: ${new Date(pace.until).toISOString()} sonrasını bekliyor`, (empty || failed) && `${empty} boş, ${failed} hatalı`].filter(Boolean).join('; ')
  recordRun(c.source, 'detail', done, !stuck, note || undefined)
  const result = { done, empty, failed, seconds: Math.round((Date.now() - started) / 1000), gap: Math.round(pace.gap), ...(refused ? { refused, waitMinutes: Math.round((pace.until - Date.now()) / MINUTE) } : {}) }
  log(c.label, 'trickle', JSON.stringify(result))
  return result
}

let busy = false

/** Read what is due from every seller that is read this way. The server calls it every minute; most calls find nothing to do. */
export async function trickle() {
  if (busy) return
  busy = true
  try {
    await settled()
    const results = await Promise.all(CONNECTORS.filter(c => c.trickle).map(async c => [c.source, await read(c)] as const))
    const fresh = Number(getMeta('trickled') ?? 0) + results.reduce((n, [, r]) => n + (r?.done ?? 0), 0)
    setMeta('trickled', String(fresh))
    // A rebuild holds the site up for some seconds, so new pages wait for others: an hour when there are many, else six.
    const age = Date.now() - Date.parse(getMeta('built_at') ?? '1970-01-01')
    if (fresh && !isRefreshing() && age > (fresh >= 300 ? HOUR : 6 * HOUR)) {
      log('built', await rebuild({ record: false }))
      setMeta('trickled', '0')
    }
    return Object.fromEntries(results.filter(([, r]) => r))
  }
  finally { busy = false }
}
