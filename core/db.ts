// One SQLite file holds everything: raw listings per seller, the merged events built from them, and the search index.
import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fixCoords } from './places.ts'
import { tidy } from './text.ts'

/** One session of one event at one seller. */
export interface Listing {
  source: string
  /** The seller's id for this session; unique within the seller. */
  sourceId: string
  /** The seller's id for the event the session belongs to. */
  eventKey: string
  url: string
  title: string
  /** Local time in Europe/Istanbul, "2026-10-17T21:00". */
  startsAt: string
  venue: string
  city: string | null
  lat?: number | null
  lon?: number | null
  /** Lira. */
  priceMin?: number | null
  priceMax?: number | null
  /** The price is the seller's one figure for every date of the event, not this session's own: never compare it session by session. */
  seriesPrice?: boolean
  soldOut?: boolean
  srcCat?: string | null
  performers?: string[]
  image?: string | null
  /** İstanbul district, when the seller's address names one. */
  district?: string | null
  /** Street address, kept only for sellers that send no coordinates. */
  address?: string | null
  /** The seller's own description, as plain text. */
  description?: string | null
}

/**
 * Sellers whose lowest price comes from their full price list, sold-out categories included (Passo shows category
 * availability only to signed-in buyers). Such a price may not be buyable, so it never counts as the cheaper side.
 */
export const LIST_PRICE_SOURCES = new Set(['passo'])

const SCHEMA = `
create table if not exists listings (
  id integer primary key,
  source text not null, source_id text not null, event_key text not null,
  url text not null, title text not null, starts_at text not null,
  venue text not null default '', city text, lat real, lon real,
  price_min real, price_max real, sold_out integer not null default 0,
  src_cat text, performers text, image text,
  detailed integer not null default 0, last_seen text not null,
  event_id text,
  unique (source, source_id)
);
create index if not exists listings_event_key on listings (source, event_key);
create index if not exists listings_event on listings (event_id, starts_at);
create index if not exists listings_start on listings (starts_at);

-- When we first saw each seller event, kept apart from listings because those rows get replaced.
create table if not exists seen (source text, event_key text, first_seen text not null, primary key (source, event_key));

-- Detail fetches: one row per seller event. fetched_at null means "not fetched yet".
create table if not exists fetches (
  source text, event_key text, sort_at text, fetched_at text, ok integer,
  primary key (source, event_key)
);

create table if not exists events (
  id text primary key,
  title text not null, cat text not null, sub text,
  city text, side text, venue text, lat real, lon real, image text,
  first_start text not null, last_start text not null, sessions integer not null,
  price_min real, price_max real, sellers text not null, sold_out integer not null default 0,
  first_seen text not null, venue_slug text,
  district text,
  -- Open nearly every day (a museum, a theme park): kept out of the day-by-day lists.
  ongoing integer not null default 0,
  -- Lira saved by buying from the cheapest seller instead of the dearest, for the same session.
  saving real,
  description text, description_source text,
  -- How much visitors care, set after every build (interest.ts).
  popularity real not null default 0,
  -- The show this is one date or city of: the same for every stop of a tour.
  act text
);
create index if not exists events_venue on events (venue_slug);
create index if not exists events_image on events (image);

create table if not exists artists (slug text primary key, name text not null, image text, events integer not null, popularity real not null default 0);
create table if not exists event_artists (event_id text, slug text, primary key (event_id, slug));
create index if not exists event_artists_slug on event_artists (slug);
create table if not exists venues (slug text primary key, name text not null, city text, lat real, lon real, events integer not null, popularity real not null default 0);
-- Daily totals of what visitors opened and followed to a seller (interest.ts).
create table if not exists interest (kind text not null, id text not null, day text not null, opens integer not null default 0, tickets integer not null default 0, saves integer not null default 0, primary key (kind, id, day)) without rowid;

-- Which address each seller's entry (event) or hall name (venue) belongs to, and where given-up addresses lead (addresses.ts).
create table if not exists address_keys (kind text not null, key text not null, id text not null, since text not null, at text not null, primary key (kind, key)) without rowid;
create index if not exists address_keys_id on address_keys (kind, id);
create table if not exists address_moves (kind text not null, old text not null, id text not null, primary key (kind, old)) without rowid;
create index if not exists address_moves_id on address_moves (kind, id);

-- Events whose last date has passed, so an artist's or venue's page outlives its tickets.
create table if not exists past_events (id text not null, starts_at text not null, title text not null, cat text not null, city text, venue text, venue_slug text, image text, primary key (id, starts_at));
create index if not exists past_events_venue on past_events (venue_slug);
create index if not exists past_events_image on past_events (image);
create table if not exists past_artists (event_id text not null, slug text not null, name text not null, primary key (slug, event_id));

-- A saved search that reports events first seen after it was last looked at. One browser is one "device".
create table if not exists alerts (
  id integer primary key, device text not null, label text not null, query text not null, link text not null,
  created_at text not null, seen_at text not null, notified_at text
);
create index if not exists alerts_device on alerts (device);

-- Hand corrections to the automatic merge. a and b are listing group keys (see groupKey in build.ts).
create table if not exists overrides (
  id integer primary key, kind text not null check (kind in ('merge', 'split')), a text not null, b text not null,
  note text, created_at text not null, unique (kind, a, b)
);
-- Hand-picked categories, keyed by the normalised title so every date of a tour follows.
create table if not exists cat_overrides (title_key text primary key, cat text not null, sub text, title text, created_at text not null);
create index if not exists events_city on events (city);
create index if not exists events_cat on events (cat, sub);
create virtual table if not exists events_fts using fts5 (id unindexed, text, tokenize = 'trigram');
create table if not exists meta (key text primary key, value text);

-- Every word in the search index with how often it occurs, for correcting typos.
create table if not exists terms (term text primary key, n integer not null);

-- What each event looked like at the last build, and what changed since: the source of price and availability alerts.
create table if not exists event_state (event_id text primary key, title text, price_min real, sold_out integer, sellers text);
create table if not exists event_changes (
  id integer primary key, event_id text not null, title text not null,
  kind text not null, old text, new text, at text not null
);
create index if not exists event_changes_event on event_changes (event_id, at);

-- What each seller asked for each date, noted whenever it changed (prices.ts). price null: sold out.
create table if not exists price_log (source text not null, event_key text not null, starts_at text not null, price real, at text not null, primary key (source, event_key, starts_at, at)) without rowid;
-- Mistakes reported by visitors (reports.ts). Closing one deletes it.
create table if not exists reports (event_id text not null, kind text not null, profile text not null, title text not null, note text, at text not null, primary key (event_id, kind, profile));

-- One row per connector run, for the status page.
create table if not exists runs (id integer primary key, source text not null, kind text not null, at text not null, count integer, ok integer not null, note text);
create index if not exists runs_source on runs (source, at);

-- A profile is what a browser's cookie points at. Its short code links another device to the same profile; feed is the
-- address of its calendar, which may be handed around and so must not be that code.
create table if not exists profiles (id text primary key, code text unique not null, created_at text not null, feed text);
-- Saved events, stored by listing group so they survive event ids changing after a merge.
create table if not exists favorites (profile text, gkey text, event_id text, title text, added_at text not null, primary key (profile, gkey));

-- Genres looked up for artists no seller gave a genre to.
-- Browsers that turned notifications on, each tied to the profile it belongs to.
create table if not exists push_subs (endpoint text primary key, profile text not null, p256dh text not null, auth text not null, created_at text not null);
create index if not exists push_subs_profile on push_subs (profile);

-- Halls looked up in OpenStreetMap (geocode.ts). lat null: asked and not found.
create table if not exists geocodes (key text primary key, lat real, lon real, found text, at text not null);

create table if not exists artist_genres (slug text primary key, sub text, source text not null, at text not null);
`

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no 0/O, 1/I/L
export const newCode = () => Array.from(randomBytes(8), b => ALPHABET[b % ALPHABET.length]).join('')
export const newFeed = () => randomBytes(18).toString('base64url')

let handle: DatabaseSync | undefined

export function db(): DatabaseSync {
  if (handle) return handle
  const file = resolve(process.env.TEKGISE_DB ?? 'data/tekgise.db')
  mkdirSync(dirname(file), { recursive: true })
  handle = new DatabaseSync(file)
  handle.exec('pragma journal_mode = wal; pragma busy_timeout = 5000; pragma synchronous = normal;')
  // Events are rebuilt from listings on every run, so an out-of-date table is simply dropped.
  const columns = handle.prepare(`select name from pragma_table_info('events')`).all() as { name: string }[]
  if (columns.length && !columns.some(c => c.name === 'ongoing')) handle.exec('drop table events')
  handle.exec(SCHEMA)
  const listingColumns = (handle.prepare(`select name from pragma_table_info('listings')`).all() as { name: string }[]).map(c => c.name)
  for (const [name, type] of [['district', 'text'], ['description', 'text'], ['suspect', 'integer not null default 0'], ['series_price', 'integer not null default 0'], ['session', 'text'], ['address', 'text']] as const)
    if (!listingColumns.includes(name)) handle.exec(`alter table listings add column ${name} ${type}`)
  for (const table of ['events', 'artists', 'venues'])
    if (!handle.prepare('select 1 from pragma_table_info(?) where name = ?').get(table, 'popularity')) handle.exec(`alter table ${table} add column popularity real not null default 0`)
  if (!handle.prepare(`select 1 from pragma_table_info('events') where name = 'act'`).get()) handle.exec('alter table events add column act text')
  if (!handle.prepare(`select 1 from pragma_table_info('interest') where name = 'saves'`).get()) handle.exec('alter table interest add column saves integer not null default 0')
  const stateColumns = handle.prepare(`select name from pragma_table_info('event_state')`).all() as { name: string }[]
  if (!stateColumns.some(c => c.name === 'changed_at')) handle.exec('alter table event_state add column changed_at text')
  const profileColumns = handle.prepare(`select name from pragma_table_info('profiles')`).all() as { name: string }[]
  if (!profileColumns.some(c => c.name === 'feed')) {
    // Calendars used to be addressed by the link code, so every code handed out until now is replaced as well.
    handle.exec('begin; alter table profiles add column feed text')
    const renew = handle.prepare('update profiles set code = ?, feed = ? where id = ?')
    for (const { id } of handle.prepare('select id from profiles').all() as { id: string }[]) renew.run(newCode(), newFeed(), id)
    handle.exec('commit')
  }
  handle.exec('create unique index if not exists profiles_feed on profiles (feed)')
  // Rows stored before the flag existed: Biletinial's catalogue price and Mobilet's price list cover every date.
  if (!listingColumns.includes('series_price')) {
    handle.exec(`update listings set series_price = 1 where price_min is not null and ((source = 'biletinial' and detailed = 0)
      or (source = 'mobilet' and event_key in (select event_key from listings where source = 'mobilet' group by 1 having count(*) > 1)))`)
  }
  return handle
}

export function tx<T>(fn: () => T): T {
  const d = db()
  d.exec('begin immediate')
  try {
    const out = fn()
    d.exec('commit')
    return out
  }
  catch (e) {
    d.exec('rollback')
    throw e
  }
}

const now = () => new Date().toISOString()

function insert(l: Listing, detailed: boolean) {
  // Sellers' quirks are fixed once, here, so everything downstream sees clean values.
  const place = fixCoords(l.lat, l.lon)
  const where = place && place !== 'abroad' ? place : { lat: null, lon: null }
  // A price under ₺5 is a placeholder (Mobilet lists some matches at ₺1), not a ticket.
  const price = (p: number | null | undefined) => (p != null && p >= 5 ? p : null)
  l = { ...l, title: tidy(l.title) || l.title, venue: tidy(l.venue), lat: where.lat, lon: where.lon, priceMin: price(l.priceMin), priceMax: price(l.priceMax) }
  db().prepare(`insert or replace into listings (source, source_id, event_key, url, title, starts_at, venue, city, lat, lon, price_min, price_max, sold_out, src_cat, performers, image, detailed, last_seen, district, description, series_price, address)
    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    l.source, l.sourceId, l.eventKey, l.url, l.title, l.startsAt, l.venue ?? '', l.city ?? null, l.lat ?? null, l.lon ?? null,
    l.priceMin ?? null, l.priceMax ?? null, l.soldOut ? 1 : 0, l.srcCat ?? null, JSON.stringify(l.performers ?? []), l.image ?? null, detailed ? 1 : 0, now(),
    l.district ?? null, l.description ? l.description.slice(0, 2400) : null, l.seriesPrice && l.priceMin != null ? 1 : 0, l.address || null,
  )
}

function remember(source: string, eventKey: string, sortAt: string | null) {
  db().prepare('insert or ignore into seen (source, event_key, first_seen) values (?, ?, ?)').run(source, eventKey, now())
  db().prepare('insert into fetches (source, event_key, sort_at) values (?, ?, ?) on conflict do update set sort_at = excluded.sort_at').run(source, eventKey, sortAt)
}

/**
 * Store what a seller's listing call returned. Events that already have detailed rows are only refreshed,
 * since the listing knows less than the detail page. Events the seller no longer lists are removed.
 */
export function applyList(source: string, rows: Listing[], opts: { complete: boolean }) {
  const groups = new Map<string, Listing[]>()
  for (const r of rows) groups.set(r.eventKey, [...(groups.get(r.eventKey) ?? []), r])
  tx(() => {
    const d = db()
    const hasDetail = d.prepare('select 1 from listings where source = ? and event_key = ? and detailed = 1 limit 1')
    for (const [key, list] of groups) {
      const sortAt = list.map(l => l.startsAt).sort()[0]!
      remember(source, key, sortAt)
      if (hasDetail.get(source, key)) {
        d.prepare('update listings set last_seen = ?, address = coalesce(?, address) where source = ? and event_key = ?').run(now(), list[0]!.address || null, source, key)
        if (opts.complete && list.every(l => l.soldOut)) d.prepare('update listings set sold_out = 1 where source = ? and event_key = ?').run(source, key)
        continue
      }
      d.prepare('delete from listings where source = ? and event_key = ?').run(source, key)
      for (const l of list) insert(l, false)
    }
    if (opts.complete && groups.size && !shrankTooMuch(source, groups.size)) forget(source, new Set(groups.keys()))
  })
}

/** True when a listing came back with under half the events we already hold for that seller. */
export function shrankTooMuch(source: string, incoming: number): boolean {
  const known = (db().prepare('select count(*) as n from fetches where source = ?').get(source) as { n: number }).n
  return known >= 40 && incoming < known * 0.5
}

export function recordRun(source: string, kind: 'list' | 'detail', count: number, ok: boolean, note?: string) {
  db().prepare('insert into runs (source, kind, at, count, ok, note) values (?, ?, ?, ?, ?, ?)').run(source, kind, now(), count, ok ? 1 : 0, note ?? null)
  db().prepare(`delete from runs where at < ?`).run(new Date(Date.now() - 30 * 86400e3).toISOString())
}

/** Record event keys that have no listing data yet (a sitemap). */
export function applyKeys(source: string, keys: string[]) {
  tx(() => {
    for (const k of keys) remember(source, k, null)
    if (keys.length && !shrankTooMuch(source, keys.length)) {
      forget(source, new Set(keys))
      db().prepare('update listings set last_seen = ? where source = ?').run(now(), source)
    }
  })
}

function forget(source: string, keep: Set<string>) {
  const d = db()
  const known = d.prepare('select event_key from fetches where source = ?').all(source) as { event_key: string }[]
  for (const { event_key } of known) {
    if (keep.has(event_key)) continue
    d.prepare('delete from listings where source = ? and event_key = ?').run(source, event_key)
    d.prepare('delete from fetches where source = ? and event_key = ?').run(source, event_key)
  }
}

/** Replace an event's rows with what its detail page said. An empty result keeps the old rows and just records the attempt. */
export function applyDetail(source: string, eventKey: string, rows: Listing[], ok = true) {
  tx(() => {
    const d = db()
    if (rows.length) {
      // Keep the rows attached to their merged event, so the site does not lose it until the next build.
      const prev = d.prepare('select event_id from listings where source = ? and event_key = ? and event_id is not null limit 1').get(source, eventKey) as { event_id: string } | undefined
      d.prepare('delete from listings where source = ? and event_key = ?').run(source, eventKey)
      for (const l of rows) insert(l, true)
      if (prev) d.prepare('update listings set event_id = ? where source = ? and event_key = ?').run(prev.event_id, source, eventKey)
    }
    d.prepare('insert into fetches (source, event_key, fetched_at, ok) values (?, ?, ?, ?) on conflict do update set fetched_at = excluded.fetched_at, ok = excluded.ok').run(source, eventKey, now(), ok ? 1 : 0)
    d.prepare('insert or ignore into seen (source, event_key, first_seen) values (?, ?, ?)').run(source, eventKey, now())
  })
}

/**
 * Event keys to fetch next: never-fetched first (soonest events first), then yesterday's failures, then the stalest.
 * A failure is usually a passing hiccup at the seller, so it is tried again the next day instead of after three.
 */
export function detailQueue(source: string, max: number, refreshAfterHours = 72, retryAfterHours = 20): string[] {
  const ago = (h: number) => new Date(Date.now() - h * 3600e3).toISOString()
  return (db().prepare(`select event_key from fetches where source = ? and (fetched_at is null or fetched_at < ? or (ok = 0 and fetched_at < ?))
    order by fetched_at is not null, ok = 1, coalesce(sort_at, '9999'), fetched_at limit ?`).all(source, ago(refreshAfterHours), ago(retryAfterHours), max) as { event_key: string }[]).map(r => r.event_key)
}

/** Every stored row of one seller event, for connectors that need the dates the catalogue gave. */
export function rowsFor(source: string, eventKey: string): Listing[] {
  return (db().prepare('select starts_at from listings where source = ? and event_key = ?').all(source, eventKey) as { starts_at: string }[]).map(r => ({ ...stubFor(source, eventKey)!, startsAt: r.starts_at }))
}

export function stubFor(source: string, eventKey: string): Listing | null {
  const r = db().prepare('select * from listings where source = ? and event_key = ? order by starts_at limit 1').get(source, eventKey) as any
  if (!r) return null
  return { source: r.source, sourceId: r.source_id, eventKey: r.event_key, url: r.url, title: r.title, startsAt: r.starts_at, venue: r.venue, city: r.city, lat: r.lat, lon: r.lon, priceMin: r.price_min, priceMax: r.price_max, soldOut: !!r.sold_out, srcCat: r.src_cat, performers: JSON.parse(r.performers ?? '[]'), image: r.image, district: r.district, description: r.description, seriesPrice: !!r.series_price }
}
