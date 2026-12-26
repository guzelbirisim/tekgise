// How much visitors care about each event, artist and venue: daily totals of pages opened and ticket links followed.
// Only totals are stored. Who did it is known for the running day, in memory, as a scrambled mark nothing leads back from.
import { createHash, randomBytes } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { current } from './addresses.ts'
import known from './artist-fame.json' with { type: 'json' }
import { db } from './db.ts'
import { networkOf } from './reports.ts'

export type Kind = 'event' | 'artist' | 'venue'
const KEEP_DAYS = 90
/** After this many days a visit counts half. */
const HALF_LIFE = 14
/** Following a ticket link or saving says more than a look. */
const WEIGHT = { opens: 1, tickets: 4, saved: 6, alert: 6 }
/** One connection may be a whole campus, but it does not decide what is popular. */
const PER_THING = 5, PER_NETWORK = 400

/** Readers a month of the artist's Wikipedia page (scripts/artist-fame.mjs) as 0 to 10 points: 30 readers none, 25,000 ten. */
const FAME: Record<string, number> = known
export const famePoints = (readers = 0) => Math.min(10, Math.max(0, (Math.log10(readers || 1) - 1.5) * 3.45))

let day = '', salt = randomBytes(16)
const seen = new Set<string>()
const counts = new Map<string, number>()

/** Notes a visit; the same visitor doing the same again that day adds nothing. Returns whether it counted. */
export function noteInterest(visitor: { address: string, agent: string }, kind: unknown, id: unknown, what: unknown, now = new Date()): boolean {
  if ((kind !== 'event' && kind !== 'artist' && kind !== 'venue') || typeof id !== 'string' || (what !== 'open' && what !== 'ticket') || (what === 'ticket' && kind !== 'event')) return false
  const table = { event: 'events where id', artist: 'artists where slug', venue: 'venues where slug' }[kind]
  const key = kind === 'artist' ? id : current(kind, id)
  if (!db().prepare(`select 1 from ${table} = ?`).get(key)) return false

  const today = now.toISOString().slice(0, 10)
  if (today !== day) { day = today; salt = randomBytes(16); seen.clear(); counts.clear() }
  const mark = (...parts: string[]) => createHash('sha256').update(salt).update(parts.join('\n')).digest('base64url').slice(0, 16)
  const network = networkOf(visitor.address, 3), thing = `${kind} ${key} ${what}`
  const once = mark(network, visitor.agent, thing), perNetwork = mark(network), perThing = mark(network, thing)
  if (seen.has(once) || (counts.get(perNetwork) ?? 0) >= PER_NETWORK || (counts.get(perThing) ?? 0) >= PER_THING) return false
  if (seen.size < 500_000) seen.add(once)
  for (const k of [perNetwork, perThing]) counts.set(k, (counts.get(k) ?? 0) + 1)

  db().prepare(`insert into interest (kind, id, day, opens, tickets) values (?, ?, ?, ?, ?)
    on conflict do update set opens = opens + excluded.opens, tickets = tickets + excluded.tickets`).run(kind, key, today, what === 'open' ? 1 : 0, what === 'ticket' ? 1 : 0)
  return true
}

/** What was counted under an address that was given up goes to the one that took its place. */
export function moveInterest(d: DatabaseSync, kind: Kind, from: string, to: string) {
  d.prepare(`insert into interest (kind, id, day, opens, tickets) select kind, ?, day, opens, tickets from interest where kind = ? and id = ?
    on conflict do update set opens = opens + excluded.opens, tickets = tickets + excluded.tickets`).run(to, kind, from)
  d.prepare('delete from interest where kind = ? and id = ?').run(kind, from)
}

/** Interest per event, artist and venue id, recent days counting most. */
function measured(d: DatabaseSync, now: Date) {
  const out = { event: new Map<string, number>(), artist: new Map<string, number>(), venue: new Map<string, number>() }
  const add = (kind: Kind, id: string, n: number) => out[kind].set(id, (out[kind].get(id) ?? 0) + n)
  d.prepare('delete from interest where day < ?').run(new Date(now.getTime() - KEEP_DAYS * 86400e3).toISOString().slice(0, 10))
  for (const r of d.prepare('select kind, id, day, opens, tickets from interest').all() as { kind: Kind, id: string, day: string, opens: number, tickets: number }[]) {
    const age = Math.max(0, (now.getTime() - Date.parse(`${r.day}T12:00:00Z`)) / 86400e3)
    add(r.kind, r.id, (r.opens * WEIGHT.opens + r.tickets * WEIGHT.tickets) * 0.5 ** (age / HALF_LIFE))
  }
  for (const r of d.prepare('select event_id as id, count(*) as n from favorites where event_id is not null group by 1').all() as { id: string, n: number }[]) add('event', r.id, r.n * WEIGHT.saved)
  for (const { query } of d.prepare('select query from alerts').all() as { query: string }[]) {
    try {
      const { sanatci, mekan } = JSON.parse(query)
      if (sanatci) add('artist', String(sanatci), WEIGHT.alert)
      if (mekan) add('venue', current('venue', String(mekan)), WEIGHT.alert)
    }
    catch { /* an alert that cannot be read says nothing */ }
  }
  return out
}

/**
 * Sets the popularity of everything just built. What visitors do decides; until they have, how known the act is and
 * the trade's own signs give an order: more sellers, more cities on the tour, a date already sold out. All of that is worth
 * about a dozen looks, so it fades by itself as visitors come.
 */
export function ratePopularity(d: DatabaseSync, now = new Date()) {
  const seen = measured(d, now)
  const events = d.prepare('select id, sellers, venue_slug as venue, city, ongoing from events').all() as { id: string, sellers: string, venue: string | null, city: string | null, ongoing: number }[]
  const partly = new Set((d.prepare('select distinct event_id as id from listings where sold_out = 1 and event_id is not null').all() as { id: string }[]).map(r => r.id))
  const eventById = new Map(events.map(e => [e.id, e]))
  const acts = Map.groupBy(d.prepare('select event_id as id, slug from event_artists').all() as { id: string, slug: string }[], r => r.slug)
  const actsOf = new Map<string, string[]>()

  const artistScore = new Map<string, number>()
  for (const [slug, list] of acts) {
    const cities = new Set<string>()
    let score = seen.artist.get(slug) ?? 0
    for (const { id } of list) {
      actsOf.set(id, [...(actsOf.get(id) ?? []), slug])
      score += seen.event.get(id) ?? 0
      const city = eventById.get(id)?.city
      if (city) cities.add(city)
    }
    artistScore.set(slug, score + famePoints(Object.hasOwn(FAME, slug) ? FAME[slug] : 0) + Math.min(2, Math.log2(cities.size || 1) / 2))
  }
  const venueScore = new Map<string, number>()
  const setEvent = d.prepare('update events set popularity = ? where id = ?')
  for (const e of events) {
    const own = seen.event.get(e.id) ?? 0
    // A new date of an act people look for is worth showing before anyone has opened it.
    const act = Math.max(0, ...(actsOf.get(e.id) ?? []).map(s => artistScore.get(s)!))
    setEvent.run(own + act * 0.3 + Math.min(3, e.sellers.split(',').length - 1) * 0.7 + (partly.has(e.id) ? 0.5 : 0), e.id)
    if (e.venue) venueScore.set(e.venue, (venueScore.get(e.venue) ?? 0) + own)
  }
  const setArtist = d.prepare('update artists set popularity = ? where slug = ?')
  for (const [slug, score] of artistScore) setArtist.run(score, slug)
  const setVenue = d.prepare('update venues set popularity = ? + min(2, events / 50.0) where slug = ?')
  for (const { slug } of d.prepare('select slug from venues').all() as { slug: string }[]) setVenue.run((seen.venue.get(slug) ?? 0) + (venueScore.get(slug) ?? 0), slug)
}
