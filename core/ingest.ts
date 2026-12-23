// The ingest steps, shared by the command line (core/cli.ts) and the server's scheduled refresh.
import { CONNECTORS as MAIN_CONNECTORS } from './connectors.ts'
import type { Connector } from './connectors.ts'
import { EXTRA_CONNECTORS } from './connectors-extra.ts'
import { applyDetail, applyKeys, applyList, db, detailQueue, recordRun, rowsFor, shrankTooMuch, stubFor } from './db.ts'
import { lookUpGenres } from './genres.ts'
import type { Listing } from './db.ts'
import { notify } from './notify.ts'
import { rebuild, settled } from './rebuild.ts'
import { fold, NOT_AN_EVENT } from './text.ts'

// TEKGISE_ONLY and TEKGISE_SKIP (comma-separated seller ids) limit a run.
const ids = (v?: string) => (v ?? '').split(',').map(s => s.trim()).filter(Boolean)
const ONLY = ids(process.env.TEKGISE_ONLY), SKIP = ids(process.env.TEKGISE_SKIP)
export const CONNECTORS = [...MAIN_CONNECTORS, ...EXTRA_CONNECTORS].filter(c => (!ONLY.length || ONLY.includes(c.source)) && !SKIP.includes(c.source))

export const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a)

/** Sellers sometimes leave the price off one session of an event; its other sessions are the best estimate. */
function fillPrices(rows: Listing[]): Listing[] {
  const known = rows.map(r => r.priceMin).filter((p): p is number => p != null && p > 0)
  if (!known.length || known.length === rows.length) return rows
  const low = Math.min(...known)
  // A filled-in price is another session's, so it is marked as the series' and never compared session by session.
  return rows.map(r => (r.priceMin == null ? { ...r, priceMin: low, seriesPrice: true } : r))
}

/** Every session of one event, from the seller. */
export async function fetchDetail(c: Connector, key: string) {
  try { return fillPrices(await c.detail!(key, stubFor(c.source, key), rowsFor(c.source, key))) }
  // Whatever came of it is stored next.
  finally { await settled() }
}

const listedWithin = (source: string, hours: number) => !!db().prepare(`select 1 from runs where source = ? and kind = 'list' and ok = 1 and at > ? limit 1`).get(source, new Date(Date.now() - hours * 3600e3).toISOString())

/** Cheap pass: every seller's catalogue. */
export async function list(only?: string) {
  await Promise.all(CONNECTORS.filter(c => !only || c.source === only).map(async (c) => {
    try {
      const { rows: listed, keys, detailed } = await c.list()
      await settled()
      // Never shown, and their pages only fail.
      const rows = listed?.filter(r => !NOT_AN_EVENT.test(fold(r.title)))
      const count = rows ? new Set(rows.map(r => r.eventKey)).size : keys?.length ?? 0
      const shrank = shrankTooMuch(c.source, count)
      recordRun(c.source, 'list', count, count > 0 && !shrank, shrank ? 'Liste yarıdan fazla küçüldü; eski veriler korundu' : count ? undefined : 'Liste boş döndü')
      if (keys) applyKeys(c.source, keys)
      if (rows && detailed) {
        // The listing already has everything, so each event is stored as if its detail was fetched.
        const byEvent = Map.groupBy(rows, r => r.eventKey)
        applyList(c.source, rows, { complete: true })
        for (const [key, list] of byEvent) applyDetail(c.source, key, list)
      }
      else if (rows) {
        applyList(c.source, rows, { complete: true })
      }
      log(c.label, 'listed', rows?.length ?? keys?.length ?? 0)
    }
    catch (e: any) {
      await settled()
      log(c.label, 'list failed:', e.message)
      // A seller that limits requests may refuse just now; its last catalogue will do for another day.
      if (c.trickle && e.status === 429 && listedWithin(c.source, 48)) return
      recordRun(c.source, 'list', 0, false, String(e.message).slice(0, 200))
    }
  }))
}

/** Expensive pass: prices and coordinates for up to `max` events per seller, new ones first. */
export async function detail(max: number, only?: string, skipTrickled = false) {
  await Promise.all(CONNECTORS.filter(c => c.detail && (!only || c.source === only) && !(skipTrickled && c.trickle)).map(async (c) => {
    const queue = detailQueue(c.source, max)
    let done = 0, empty = 0, failed = 0, streak = 0
    for (const key of queue) {
      try {
        const rows = await fetchDetail(c, key)
        applyDetail(c.source, key, rows, rows.length > 0)
        if (!rows.length) empty++
        streak = 0
      }
      catch (e: any) {
        failed++
        applyDetail(c.source, key, [], false)
        // A page that is simply gone (a season ticket, a removed event) says nothing about the seller's health.
        if (e.status === 404) continue
        // A run of other failures means the seller is blocking or down; stop instead of hammering it.
        if (++streak >= 8) { log(c.label, 'stopping after repeated failures:', e.message); break }
      }
      if (++done % 100 === 0) log(c.label, `${done}/${queue.length}`, `(${empty} empty, ${failed} failed)`)
      if (done % 500 === 0) log('rebuilt', await rebuild({ record: false }))
    }
    log(c.label, 'details done', done, `(${empty} empty, ${failed} failed)`)
    if (done) recordRun(c.source, 'detail', done, failed + empty < Math.max(3, done * 0.3), failed + empty ? `${empty} boş, ${failed} hatalı` : undefined)
  }))
}

let running = false
export const isRefreshing = () => running

/**
 * The whole refresh: catalogue, details for new and stale events, merge, then alerts. One at a time.
 * It runs once a day and a detail counts as stale after three days, so the budget has to cover a third of the
 * biggest catalogue; at 300 most prices were over a week old. Sellers that limit requests are read by trickle.ts instead.
 */
export async function refresh(max = 1800) {
  if (running) return { skipped: 'a refresh is already running' }
  running = true
  const started = Date.now()
  try {
    await list()
    log('built', await rebuild({ record: false }))
    await detail(max, undefined, true)
    await lookUpGenres(150)
    const built = await rebuild()
    const alerts = await notify()
    db().prepare('insert or replace into meta (key, value) values (?, ?)').run('refreshed_at', new Date().toISOString())
    log('refresh done', built, alerts)
    return { ...built, alerts, seconds: Math.round((Date.now() - started) / 1000) }
  }
  finally { running = false }
}
