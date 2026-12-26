// Read-side extras: the home shelves, map points, calendar files, change history and the seller status report.
import { readFileSync } from 'node:fs'
import { current } from './addresses.ts'
import { db } from './db.ts'
import { matchingEventIds, paramsFromQuery, searchEvents, SELLER_LABELS } from './query.ts'
import type { SearchParams } from './query.ts'
import { openReports } from './reports.ts'
import { fold, localIso, nowLocal } from './text.ts'

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Friday to Sunday of this week (or what is left of it). */
function weekend() {
  const today = nowLocal().slice(0, 10)
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay() || 7
  return { from: weekday >= 5 ? today : addDays(today, 5 - weekday), to: addDays(today, 7 - weekday) }
}

const homeCache = new Map<string, { at: number, value: unknown }>()

/** Shelves for the front page, narrowed to the chosen cities. Kept for five minutes: they only change with a build. */
export function getHome(cities: string[]) {
  const key = [...cities].sort().join(',')
  const hit = homeCache.get(key)
  if (hit && Date.now() - hit.at < 5 * 60e3) return hit.value as ReturnType<typeof computeHome>
  const value = computeHome(cities)
  if (homeCache.size > 200) homeCache.clear()
  homeCache.set(key, { at: Date.now(), value })
  return value
}

function computeHome(cities: string[]) {
  const base: SearchParams = { cities, size: 14, facets: false }
  const pick = (extra: SearchParams) => searchEvents({ ...base, ...extra }).items
  // The dates of one tour would fill a shelf; each act gets one place on it.
  const actOf = db().prepare('select slug from event_artists where event_id = ? order by slug limit 1')
  const varied = (extra: SearchParams) => {
    const taken = new Set<string>()
    return pick({ ...extra, sort: 'popular', size: 150 }).filter((e) => {
      const names = [(actOf.get(String(e.id)) as { slug: string } | undefined)?.slug, fold(String(e.title))].filter(n => !!n) as string[]
      if (!e.image || names.some(n => taken.has(n))) return false
      names.forEach(n => taken.add(n))
      return true
    }).slice(0, 14)
  }
  return {
    popular: varied({}),
    weekend: { range: weekend(), items: varied(weekend()) },
    cheaper: pick({ saving: true, sort: 'saving' }),
    fresh: pick({ sort: 'new', seenAfter: new Date(Date.now() - 3 * 86400e3).toISOString() }),
    ongoing: pick({ ongoing: 'only' }),
  }
}

/** One point per venue for the current filters. */
export function mapPoints(query: Record<string, unknown>) {
  const ids = matchingEventIds({ ...paramsFromQuery(query), ongoing: 'all' })
  const points = db().prepare(`select venue_slug as slug, venue as name, city, lat, lon, count(*) as count, min(first_start) as next, group_concat(title, ' • ') as titles
    from events where id in (select value from json_each(?)) and lat is not null and venue_slug is not null group by venue_slug`).all(JSON.stringify(ids)) as any[]
  return { total: ids.length, points: points.map(p => ({ ...p, titles: String(p.titles).split(' • ').slice(0, 4) })) }
}

// --- Calendar files ------------------------------------------------------------------------------

const icsTime = (local: string) => `${local.replace(/[-:]/g, '')}00`
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n')

function vevent(e: { id: string, title: string, venue: string, city: string | null }, startsAt: string, base: string) {
  // Sellers do not publish an end time; two hours is the usual length of a show.
  const end = localIso(new Date(Date.parse(`${startsAt}:00+03:00`) + 2 * 3600e3))
  return [
    'BEGIN:VEVENT',
    `UID:${e.id}-${icsTime(startsAt)}@tekgise`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;TZID=Europe/Istanbul:${icsTime(startsAt)}`,
    `DTEND;TZID=Europe/Istanbul:${icsTime(end)}`,
    `SUMMARY:${icsText(e.title)}`,
    `LOCATION:${icsText([e.venue, e.city].filter(Boolean).join(', '))}`,
    `URL:${base}/e/${e.id}`,
    'END:VEVENT',
  ].join('\r\n')
}

const calendar = (events: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//tekgise//TR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:tekgişe', ...events, 'END:VCALENDAR'].join('\r\n') + '\r\n'

/** One session of an event as a calendar file. */
export function eventIcs(address: string, startsAt: string | undefined, base: string): string | null {
  const d = db()
  const id = current('event', address)
  const e = d.prepare('select id, title, venue, city, first_start from events where id = ?').get(id) as any
  if (!e) return null
  const known = d.prepare('select 1 from listings where event_id = ? and coalesce(session, starts_at) = ?').get(id, startsAt ?? '')
  return calendar([vevent(e, known ? startsAt! : e.first_start, base)])
}

/** A profile's saved events as a calendar feed a phone can subscribe to. */
export function savedIcs(profile: string, base: string): string {
  const rows = db().prepare(`select e.id, e.title, e.venue, e.city, (select min(l.starts_at) from listings l where l.event_id = e.id and l.starts_at >= ?) as next
    from favorites f join events e on e.id = f.event_id where f.profile = ?`).all(`${nowLocal().slice(0, 10)}T00:00`, profile) as any[]
  return calendar(rows.filter(r => r.next).map(r => vevent(r, r.next, base)))
}

// --- Changes ---------------------------------------------------------------------------------------

/** Price and availability changes for a set of events over the last two weeks, newest first. */
export function changesFor(ids: string[]) {
  if (!ids.length) return []
  const since = new Date(Date.now() - 14 * 86400e3).toISOString()
  return db().prepare(`select c.event_id as id, c.title, c.kind, c.old, c.new, c.at from event_changes c
    where c.event_id in (select value from json_each(?)) and c.at > ? and c.kind != 'price_rise' order by c.at desc limit 40`).all(JSON.stringify(ids), since)
}

// Written by scripts/server/tekgise-deploy; absent everywhere but on the server.
function failedDeploy(): { version: string, reason: string, at: string } | null {
  try { return JSON.parse(readFileSync('/var/lib/tekgise-deploy/state.json', 'utf8')).failed ?? null }
  catch { return null }
}

// --- Status ----------------------------------------------------------------------------------------

export function getStatus() {
  const d = db()
  const meta = (key: string) => (d.prepare('select value from meta where key = ?').get(key) as any)?.value ?? null
  const lastRun = d.prepare('select at, count, ok, note from runs where source = ? and kind = ? order by at desc limit 1')
  const lastGood = d.prepare(`select max(at) as at from runs where source = ? and kind = 'list' and ok = 1`)
  const stored = new Map((d.prepare(`select source, count(*) as sessions, count(distinct event_key) as events, sum(detailed) as detailed, sum(price_min is not null) as priced, max(last_seen) as lastSeen from listings group by source`).all() as any[]).map(s => [s.source as string, s]))
  // Every seller, also one with nothing stored: that is the one that needs attention.
  const sources = Object.entries(SELLER_LABELS).map(([source, label]) => {
    const fetches = d.prepare('select sum(fetched_at is null) as pending, sum(ok = 0) as failed from fetches where source = ?').get(source) as any
    return {
      source, sessions: 0, events: 0, detailed: 0, priced: 0, lastSeen: null, ...stored.get(source), label, pending: fetches.pending ?? 0, failed: fetches.failed ?? 0,
      list: lastRun.get(source, 'list') ?? null, detail: lastRun.get(source, 'detail') ?? null, lastGood: (lastGood.get(source) as any)?.at ?? null,
    }
  })
  const totals = d.prepare(`select count(*) as events, sum(instr(sellers, ',') > 0) as multiSeller, sum(price_min is null) as unpriced, sum(cat = 'diger') as uncategorised, sum(ongoing) as ongoing from events`).get()
  const corrections = (d.prepare('select count(*) as n from overrides').get() as any).n + (d.prepare('select count(*) as n from cat_overrides').get() as any).n
  return { sources, totals, corrections, builtAt: meta('built_at'), refreshedAt: meta('refreshed_at'), failedDeploy: failedDeploy(), openReports: openReports() }
}
