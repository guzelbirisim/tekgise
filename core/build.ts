// Turns raw listings into merged events: the same show at the same venue, whoever sells it.
import { createHash } from 'node:crypto'
import { CATEGORY_BY_ID, fromSeller, fromTitle } from './categories.ts'
import type { Placed } from './categories.ts'
import { db, tx } from './db.ts'
import { cleanTitle, districtOf, fold, istanbulSide, km, nowLocal, slugify, titleTokens, venueTokens } from './text.ts'

interface Row {
  id: number, source: string, event_key: string, title: string, starts_at: string, venue: string, city: string | null
  lat: number | null, lon: number | null, price_min: number | null, price_max: number | null, sold_out: number
  src_cat: string | null, performers: string, image: string | null, district: string | null, description: string | null
  tok: string[], vtok: string[], acronyms: string[], minutes: number, group: number, cat: string | null, suspect: boolean
}

// Which seller's poster and title to prefer when several have the event.
const IMAGE_ORDER = ['bubilet', 'biletinial', 'bugece', 'mobilet', 'biletino', 'biletix', 'passo', 'biletimgo', 'issanat']
const TITLE_ORDER = ['biletix', 'bubilet', 'passo', 'biletinial', 'mobilet', 'bugece', 'biletino', 'biletimgo', 'issanat']
const MAX_MINUTES_APART = 90
const MAX_KM_APART = 1.2
// "Performers" that are placeholders or organisers rather than an act.
const NOT_AN_ARTIST = /^(sanatci|sanatcilar|cesitli|muhtelif|various|bubilet|biletix|passo|tba|surpriz)\b|\b(etkinlikleri|konserleri|organizasyon|organizasyonu|produksiyon|production|productions|yapim|events|entertainment|ajans)$/
// Categories where an event's title is usually just the act's name.
const TITLE_IS_ARTIST = new Set(['konser', 'standup', 'parti', 'festival'])
// One act cannot be on two stages at once, so for these a matching name and hour is enough even when sellers disagree on the hall.
const ONE_ACT = new Set(['konser', 'standup'])
// A seller's price this far below the others for the same session is almost never the same ticket.
const SUSPECT_RATIO = 0.35

/** Identifies one seller's event at one venue. Hand corrections are stored against these keys. */
export const groupKey = (r: { source: string, event_key: string, city: string | null, venue: string }) => `${r.source}|${r.event_key}|${r.city ?? ''}|${fold(r.venue)}`
export const titleKey = (title: string) => titleTokens(title).join(' ') || fold(title)

function sameTitle(a: Row, b: Row): boolean {
  if (!a.tok.length || !b.tok.length) return false
  const [small, big] = a.tok.length <= b.tok.length ? [a.tok, b.tok] : [b.tok, a.tok]
  const hit = small.filter(t => big.includes(t)).length
  return hit / small.length >= 0.8 && hit >= Math.min(2, small.length)
}

function sameVenue(a: Row, b: Row): boolean {
  // A shared distinctive word in the name beats coordinates, which sellers get wrong more often than names.
  if (a.vtok.some(t => b.vtok.includes(t))) return true
  // "HOP Sahne" is "House Of Performance": one seller's abbreviation is the other's initials.
  if (a.vtok.some(t => b.acronyms.includes(t)) || b.vtok.some(t => a.acronyms.includes(t))) return true
  if (a.lat != null && b.lat != null && a.lon != null && b.lon != null) return km(a.lat, a.lon, b.lat, b.lon) <= MAX_KM_APART
  return !a.vtok.length || !b.vtok.length
}

const sameAct = (a: Row, b: Row) =>
  !!a.cat && ONE_ACT.has(a.cat) && a.cat === b.cat
  && a.tok.length > 0 && a.tok.length === b.tok.length && a.tok.every(t => b.tok.includes(t))
  && Math.abs(a.minutes - b.minutes) <= 30
  && !!a.city && a.city === b.city

const sameSession = (a: Row, b: Row) =>
  a.source !== b.source
  && Math.abs(a.minutes - b.minutes) <= MAX_MINUTES_APART
  && (!a.city || !b.city || a.city === b.city)
  && sameTitle(a, b)
  && (sameVenue(a, b) || sameAct(a, b))

function mostCommon<T>(values: T[]): T | undefined {
  const counts = new Map<T, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
}

function place(rows: Row[], title: string): Placed {
  const placed = rows.map(r => fromSeller(r.source, r.src_cat)).filter((p): p is Placed => !!p)
  const withSub = placed.filter(p => p.sub)
  const specific = placed.filter(p => p.cat !== 'diger')
  let cat = mostCommon((withSub.length ? withSub : specific.length ? specific : placed).map(p => p.cat)) ?? 'diger'
  let sub = mostCommon(withSub.filter(p => p.cat === cat).map(p => p.sub)) ?? null
  const hint = fromTitle(title)
  if (hint && (cat === 'diger' || (hint.cat === cat && !sub) || (cat === 'konser' && hint.cat === 'festival') || (hint.cat === 'sergi' && cat === 'parti'))) {
    cat = hint.cat
    sub = hint.sub ?? sub
  }
  return { cat, sub }
}

/** Flags prices that are far below what other sellers ask for the same session, and returns each session's honest low and high. */
function judgePrices(list: Row[]) {
  let saving = 0
  const bySession = Map.groupBy(list, r => r.starts_at)
  for (const rows of bySession.values()) {
    const perSeller = new Map<string, number>()
    for (const r of rows) if (r.price_min != null && r.price_min > 0) perSeller.set(r.source, Math.min(perSeller.get(r.source) ?? Infinity, r.price_min))
    if (perSeller.size < 2) continue
    const sorted = [...perSeller.values()].sort((a, b) => a - b)
    const reference = sorted.length === 2 ? sorted[1]! : sorted[Math.floor(sorted.length / 2)]!
    for (const r of rows) if (r.price_min != null && r.price_min > 0 && r.price_min < reference * SUSPECT_RATIO) r.suspect = true
    const honest = [...perSeller.values()].filter(p => p >= reference * SUSPECT_RATIO).sort((a, b) => a - b)
    if (honest.length >= 2) saving = Math.max(saving, honest.at(-1)! - honest[0]!)
  }
  return saving
}

/** Open nearly every day over a long stretch: an attraction, not a show. */
function isOngoing(starts: string[]): boolean {
  const days = [...new Set(starts.map(s => s.slice(0, 10)))]
  if (days.length < 14) return false
  const span = (Date.parse(days.at(-1)!) - Date.parse(days[0]!)) / 86400e3 + 1
  return days.length / span >= 0.6
}

export function build() {
  const d = db()
  const today = nowLocal().slice(0, 10)
  const stale = new Date(Date.now() - 4 * 86400e3).toISOString()
  d.prepare('delete from listings where substr(starts_at, 1, 10) < ? or last_seen < ?').run(today, stale)

  const rows = d.prepare('select id, source, event_key, title, starts_at, venue, city, lat, lon, price_min, price_max, sold_out, src_cat, performers, image, district, description from listings').all() as unknown as Row[]

  // A seller's own event at one venue is one group; sessions never split it.
  const groupIndex = new Map<string, number>()
  for (const r of rows) {
    // Some sellers send 0, 0 when they have no coordinates.
    // Anything outside Turkey and Cyprus is a typo in the seller's data (one hall has longitude 2900718).
    if (r.lat != null && r.lon != null && (r.lat < 34 || r.lat > 43 || r.lon < 25 || r.lon > 46)) { r.lat = null; r.lon = null }
    // A venue named after an İstanbul district is in İstanbul, even when the seller gave no city.
    if (!r.city && districtOf(r.venue)) r.city = 'İstanbul'
    r.tok = titleTokens(r.title)
    r.vtok = venueTokens(r.venue)
    const initials = fold(r.venue).split(' ').map(w => w[0]).join('')
    r.acronyms = [3, 4, 5].filter(n => initials.length >= n).map(n => initials.slice(0, n))
    r.minutes = Number(r.starts_at.slice(11, 13)) * 60 + Number(r.starts_at.slice(14, 16))
    r.cat = fromSeller(r.source, r.src_cat)?.cat ?? null
    r.suspect = false
    const key = groupKey(r)
    if (!groupIndex.has(key)) groupIndex.set(key, groupIndex.size)
    r.group = groupIndex.get(key)!
  }
  const groupKeys = [...groupIndex.keys()]

  const parent = groupKeys.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)))
  const byDay = new Map<string, Row[]>()
  for (const r of rows) {
    const day = r.starts_at.slice(0, 10)
    byDay.set(day, [...(byDay.get(day) ?? []), r])
  }
  // Hand corrections: pairs that must never be merged, and pairs that always are.
  const overrides = d.prepare('select kind, a, b from overrides').all() as { kind: string, a: string, b: string }[]
  const pairsOf = (kind: string) => overrides.filter(o => o.kind === kind && groupIndex.has(o.a) && groupIndex.has(o.b)).map(o => [groupIndex.get(o.a)!, groupIndex.get(o.b)!] as const)
  const splits = pairsOf('split')
  const allowed = (x: number, y: number) => {
    const rx = find(x), ry = find(y)
    return !splits.some(([p, q]) => (find(p) === rx && find(q) === ry) || (find(p) === ry && find(q) === rx))
  }
  for (const [x, y] of pairsOf('merge')) if (find(x) !== find(y) && allowed(x, y)) parent[find(x)] = find(y)

  for (const day of byDay.values()) {
    for (let i = 0; i < day.length; i++) {
      for (let j = i + 1; j < day.length; j++) {
        const a = day[i]!, b = day[j]!
        if (find(a.group) !== find(b.group) && sameSession(a, b) && allowed(a.group, b.group)) parent[find(a.group)] = find(b.group)
      }
    }
  }

  const members = new Map<number, Row[]>()
  for (const r of rows) {
    const root = find(r.group)
    members.set(root, [...(members.get(root) ?? []), r])
  }

  const firstSeen = new Map<string, string>()
  for (const s of d.prepare('select source, event_key, first_seen from seen').all() as any[]) firstSeen.set(`${s.source}|${s.event_key}`, s.first_seen)

  const catOverrides = new Map((d.prepare('select title_key, cat, sub from cat_overrides').all() as { title_key: string, cat: string, sub: string | null }[]).map(o => [o.title_key, o]))
  interface Built { id: string, title: string, placed: Placed, rows: Row[], artistKey: string | null, performers: string[], artists: string[], venueSlug: string | null, saving: number, keys: string[] }
  const built: Built[] = []
  for (const list of members.values()) {
    const keys = [...new Set(list.map(r => groupKeys[r.group]!))].sort()
    const id = createHash('sha1').update(keys[0]!).digest('hex').slice(0, 10)
    const titleRow = [...list].sort((a, b) => TITLE_ORDER.indexOf(a.source) - TITLE_ORDER.indexOf(b.source) || a.title.length - b.title.length)[0]!
    const title = cleanTitle(titleRow.title)
    const performers = [...new Map(list.flatMap(r => JSON.parse(r.performers || '[]') as string[]).map(p => cleanTitle(p)).filter(p => p.length > 1 && p.length <= 60 && !NOT_AN_ARTIST.test(fold(p)))
      // Some sellers put the event's own name, or a whole billing line, in the performer field.
      .filter(p => fold(p).split(' ').length <= 5 && (titleKey(p) !== titleKey(title) || titleTokens(title).length <= 3))
      .map(p => [fold(p), p])).values()]
    const picked = catOverrides.get(titleKey(title))
    built.push({ id, title, placed: picked ? { cat: picked.cat, sub: picked.sub } : place(list, title), rows: list, artistKey: fold(performers[0] ?? '') || titleTokens(title).join(' ') || null, performers, artists: [], venueSlug: null, saving: judgePrices(list), keys })
  }

  // A seller that gives no category still sells the same kind of thing as the others do under that name.
  const catVotes = new Map<string, string[]>()
  for (const b of built) if (b.placed.cat !== 'diger' && b.artistKey) catVotes.set(b.artistKey, [...(catVotes.get(b.artistKey) ?? []), b.placed.cat])
  for (const b of built) {
    if (b.placed.cat !== 'diger' || !b.artistKey || catOverrides.has(titleKey(b.title))) continue
    const known = mostCommon(catVotes.get(b.artistKey) ?? [])
    if (known) b.placed = { cat: known, sub: null }
  }

  // Artists: every performer a seller names, plus events whose title is a known artist ("Duman Konseri").
  const artistNames = new Map<string, string[]>()
  for (const b of built) for (const p of b.performers) artistNames.set(slugify(p), [...(artistNames.get(slugify(p)) ?? []), p])
  const byTitleKey = new Map<string, string>()
  for (const [slug, names] of artistNames) byTitleKey.set(titleTokens(names[0]!).join(' '), slug)
  for (const b of built) {
    b.artists = b.performers.map(slugify)
    if (b.artists.length || !TITLE_IS_ARTIST.has(b.placed.cat)) continue
    const tok = titleTokens(b.title)
    for (let n = Math.min(tok.length, 5); n >= 1; n--) {
      const key = tok.slice(0, n).join(' ')
      const slug = key.length >= 4 ? byTitleKey.get(key) : undefined
      if (slug) { b.artists = [slug]; break }
    }
  }

  // Venues: sellers spell the same hall differently, so events are grouped by where the hall is, then by name.
  interface Venue { slug: string, names: string[], city: string | null, lat: number | null, lon: number | null, events: number }
  const venues: Venue[] = []
  const venueByKey = new Map<string, Venue>()
  const venuesByCity = new Map<string, Venue[]>()
  const venueSlugs = new Set<string>()
  for (const b of built) {
    const name = [...b.rows].sort((a, c) => c.venue.length - a.venue.length)[0]!.venue.trim()
    if (!name) continue
    const city = mostCommon(b.rows.map(r => r.city).filter(Boolean)) ?? null
    const geo = b.rows.find(r => r.lat != null && r.lon != null)
    const key = `${city ?? ''}|${venueTokens(name).join(' ') || fold(name)}`
    let venue = venueByKey.get(key)
    if (!venue && geo) venue = (venuesByCity.get(city ?? '') ?? []).find(v => v.lat != null && km(v.lat, v.lon!, geo.lat!, geo.lon!) <= 0.12)
    if (!venue) {
      let slug = slugify(`${name} ${city ?? ''}`)
      while (venueSlugs.has(slug)) slug += '-2'
      venueSlugs.add(slug)
      venue = { slug, names: [], city, lat: geo?.lat ?? null, lon: geo?.lon ?? null, events: 0 }
      venues.push(venue)
      venuesByCity.set(city ?? '', [...(venuesByCity.get(city ?? '') ?? []), venue])
    }
    venueByKey.set(key, venue)
    if (venue.lat == null && geo) { venue.lat = geo.lat; venue.lon = geo.lon }
    venue.names.push(name)
    venue.events++
    b.venueSlug = venue.slug
  }

  // An artist that some seller filed under a genre keeps that genre everywhere; a looked-up genre fills what is left.
  const lookedUp = new Map((d.prepare('select slug, sub from artist_genres where sub is not null').all() as { slug: string, sub: string }[]).map(g => [g.slug, g.sub]))
  const genreVotes = new Map<string, string[]>()
  for (const b of built) if (b.placed.cat === 'konser' && b.placed.sub && b.artistKey) genreVotes.set(b.artistKey, [...(genreVotes.get(b.artistKey) ?? []), b.placed.sub])
  for (const b of built) {
    if (b.placed.cat !== 'konser' || b.placed.sub) continue
    const known = (b.artistKey && mostCommon(genreVotes.get(b.artistKey) ?? [])) || b.artists.map(a => lookedUp.get(a)).find(Boolean)
    if (known) b.placed.sub = known
  }

  const previous = new Map((d.prepare('select event_id, price_min, sold_out, sellers from event_state').all() as any[]).map(s => [s.event_id as string, s]))
  const nowIso = new Date().toISOString()
  const termCounts = new Map<string, number>()
  let changes = 0
  const savedKeys = new Set((d.prepare('select distinct gkey from favorites').all() as { gkey: string }[]).map(f => f.gkey))

  tx(() => {
    d.exec('delete from events; delete from events_fts; delete from artists; delete from event_artists; delete from venues; delete from terms; delete from event_state; update listings set event_id = null, suspect = 0;')
    const link = d.prepare('update listings set event_id = ?, suspect = ? where id = ?')
    const insert = d.prepare(`insert or replace into events (id, title, cat, sub, city, side, venue, lat, lon, image, first_start, last_start, sessions, price_min, price_max, sellers, sold_out, first_seen, venue_slug, district, ongoing, saving, description, description_source)
      values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    const saveState = d.prepare('insert or replace into event_state (event_id, title, price_min, sold_out, sellers) values (?, ?, ?, ?, ?)')
    const logChange = d.prepare('insert into event_changes (event_id, title, kind, old, new, at) values (?, ?, ?, ?, ?, ?)')
    const artistImage = new Map<string, string>()
    const artistCount = new Map<string, number>()
    const venueName = new Map(venues.map(v => [v.slug, mostCommon(v.names)!]))
    const index = d.prepare('insert into events_fts (id, text) values (?, ?)')
    for (const b of built) {
      const list = b.rows
      const starts = [...new Set(list.map(r => r.starts_at))].sort()
      const geo = list.find(r => r.lat != null && r.lon != null)
      const city = mostCommon(list.map(r => r.city).filter(Boolean)) ?? null
      const venue = (b.venueSlug && venueName.get(b.venueSlug)) || [...list].sort((a, c) => c.venue.length - a.venue.length)[0]!.venue
      const image = [...list].filter(r => r.image).sort((a, c) => IMAGE_ORDER.indexOf(a.source) - IMAGE_ORDER.indexOf(c.source))[0]?.image ?? null
      const honest = list.filter(r => !r.suspect)
      const prices = honest.map(r => r.price_min).filter((p): p is number => p != null && p > 0)
      const highs = honest.map(r => r.price_max ?? r.price_min).filter((p): p is number => p != null && p > 0)
      const priceMin = prices.length ? Math.min(...prices) : null
      const sellers = [...new Set(list.map(r => r.source))].sort().join(',')
      const soldOut = list.every(r => r.sold_out) ? 1 : 0
      const seen = list.map(r => firstSeen.get(`${r.source}|${r.event_key}`)).filter(Boolean).sort()[0] ?? nowIso
      const cat = CATEGORY_BY_ID.has(b.placed.cat) ? b.placed.cat : 'diger'
      const sub = b.placed.sub && CATEGORY_BY_ID.get(cat)!.subs[b.placed.sub] ? b.placed.sub : null
      const described = list.filter(r => r.description).sort((a, c) => c.description!.length - a.description!.length)[0]
      const saving = priceMin && b.saving >= 20 && b.saving >= priceMin * 0.05 ? Math.round(b.saving) : null
      insert.run(b.id, b.title, cat, sub, city, city === 'İstanbul' ? istanbulSide(geo?.lon) : null, venue, geo?.lat ?? null, geo?.lon ?? null, image,
        starts[0]!, starts.at(-1)!, starts.length, priceMin, highs.length ? Math.max(...highs) : null,
        sellers, soldOut, seen, b.venueSlug,
        city === 'İstanbul' ? mostCommon(list.map(r => r.district).filter(Boolean)) ?? null : null,
        isOngoing(starts) ? 1 : 0, saving, described?.description ?? null, described?.source ?? null)

      // What changed since the last build feeds the price and availability alerts.
      const was = previous.get(b.id)
      if (was) {
        const note = (kind: string, old: unknown, now: unknown) => { logChange.run(b.id, b.title, kind, String(old ?? ''), String(now ?? ''), nowIso); changes++ }
        if (was.price_min != null && priceMin != null && priceMin < was.price_min * 0.97) note('price_drop', was.price_min, priceMin)
        if (was.price_min != null && priceMin != null && priceMin > was.price_min * 1.03) note('price_rise', was.price_min, priceMin)
        if (!was.sold_out && soldOut) note('sold_out', '', '')
        if (was.sold_out && !soldOut) note('back', '', '')
        const gained = sellers.split(',').filter(s => !String(was.sellers).split(',').includes(s))
        if (gained.length) note('new_seller', '', gained.join(','))
      }
      saveState.run(b.id, b.title, priceMin, soldOut, sellers)

      for (const slug of new Set(b.artists)) {
        d.prepare('insert or ignore into event_artists (event_id, slug) values (?, ?)').run(b.id, slug)
        artistCount.set(slug, (artistCount.get(slug) ?? 0) + 1)
        if (image && !artistImage.has(slug)) artistImage.set(slug, image)
      }
      const text = fold([...new Set(list.map(r => r.title))].join(' ') + ' ' + b.performers.join(' ') + ' ' + [...new Set(list.map(r => r.venue))].join(' ') + ' ' + (city ?? ''))
      index.run(b.id, text)
      for (const term of new Set(text.split(' '))) if (term.length >= 3) termCounts.set(term, (termCounts.get(term) ?? 0) + 1)
      for (const r of list) link.run(b.id, r.suspect ? 1 : 0, r.id)
      for (const key of b.keys) if (savedKeys.has(key)) d.prepare('update favorites set event_id = ?, title = ? where gkey = ?').run(b.id, b.title, key)
    }
    const addTerm = d.prepare('insert into terms (term, n) values (?, ?)')
    for (const [term, n] of termCounts) addTerm.run(term, n)
    for (const [slug, count] of artistCount) d.prepare('insert or replace into artists (slug, name, image, events) values (?, ?, ?, ?)').run(slug, mostCommon(artistNames.get(slug)!)!, artistImage.get(slug) ?? null, count)
    for (const v of venues) d.prepare('insert or replace into venues (slug, name, city, lat, lon, events) values (?, ?, ?, ?, ?, ?)').run(v.slug, venueName.get(v.slug)!, v.city, v.lat, v.lon, v.events)
    d.prepare('delete from event_changes where at < ?').run(new Date(Date.now() - 45 * 86400e3).toISOString())
    d.prepare('insert or replace into meta (key, value) values (?, ?)').run('built_at', nowIso)
  })

  return { listings: rows.length, events: built.length, multiSeller: built.filter(b => new Set(b.rows.map(r => r.source)).size > 1).length, artists: artistNames.size, venues: venues.length, changes }
}
