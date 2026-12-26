// Read side: everything the site asks the database.
import { oldSince } from './build.ts'
import { current } from './addresses.ts'
import { CATEGORIES } from './categories.ts'
import { db, LIST_PRICE_SOURCES } from './db.ts'
import { eventPath } from './paths.ts'
import { priceHistory } from './prices.ts'
import { editDistance, fold, nowLocal } from './text.ts'

export const SELLER_LABELS: Record<string, string> = { biletix: 'Biletix', passo: 'Passo', bubilet: 'Bubilet', biletinial: 'Biletinial', bugece: 'Bugece', mobilet: 'Mobilet', biletimgo: 'BiletimGO', issanat: 'İş Sanat' }

export interface SearchParams {
  q?: string
  cities?: string[]
  cats?: string[]
  subs?: string[]
  sellers?: string[]
  /** Inclusive local dates, "2026-10-17". */
  from?: string
  to?: string
  priceMax?: number
  multi?: boolean
  showSoldOut?: boolean
  sort?: 'date' | 'price' | 'new' | 'popular' | 'saving'
  ids?: string[]
  /** Artist and venue slugs. */
  artist?: string
  venue?: string
  /** Only events first seen after this ISO time. */
  seenAfter?: string
  /** İstanbul only: "Avrupa" / "Anadolu", and district names. */
  side?: string
  districts?: string[]
  /** Attractions that are open nearly every day: left out of dated lists unless asked for. */
  ongoing?: 'hide' | 'only' | 'all'
  /** Only events that are cheaper at one seller than another. */
  saving?: boolean
  page?: number
  size?: number
  /** Skip the filter counts when only the events are wanted. */
  facets?: boolean
}

interface Clause { key: string, sql: string, args: (string | number)[] }
const marks = (n: number) => Array(n).fill('?').join(', ')

function clauses(p: SearchParams): Clause[] {
  const out: Clause[] = []
  if (p.ids?.length) out.push({ key: 'ids', sql: `e.id in (${marks(p.ids.length)})`, args: p.ids })
  if (p.artist) out.push({ key: 'artist', sql: 'e.id in (select event_id from event_artists where slug = ?)', args: [p.artist] })
  if (p.venue) out.push({ key: 'venue', sql: 'e.venue_slug = ?', args: [p.venue] })
  if (p.seenAfter) out.push({ key: 'seen', sql: 'e.first_seen > ?', args: [p.seenAfter] })
  if (p.cities?.length) out.push({ key: 'cities', sql: `e.city in (${marks(p.cities.length)})`, args: p.cities })
  if (p.cats?.length) out.push({ key: 'cats', sql: `e.cat in (${marks(p.cats.length)})`, args: p.cats })
  if (p.subs?.length) out.push({ key: 'subs', sql: `e.sub in (${marks(p.subs.length)})`, args: p.subs })
  if (p.sellers?.length) out.push({ key: 'sellers', sql: `(${p.sellers.map(() => `instr(',' || e.sellers || ',', ?) > 0`).join(' or ')})`, args: p.sellers.map(s => `,${s},`) })
  if (p.priceMax != null) out.push({ key: 'price', sql: 'e.price_min is not null and e.price_min <= ?', args: [p.priceMax] })
  if (p.multi) out.push({ key: 'multi', sql: `instr(e.sellers, ',') > 0`, args: [] })
  if (p.side) out.push({ key: 'side', sql: 'e.side = ?', args: [p.side] })
  if (p.districts?.length) out.push({ key: 'districts', sql: `e.district in (${marks(p.districts.length)})`, args: p.districts })
  if (p.saving) out.push({ key: 'saving', sql: 'e.saving is not null', args: [] })
  // Someone looking for a specific thing should find it even if it is a permanent attraction.
  const specific = !!(p.q || p.ids?.length || p.artist || p.venue || p.seenAfter)
  if (p.ongoing === 'only') out.push({ key: 'ongoing', sql: 'e.ongoing = 1', args: [] })
  else if (p.ongoing !== 'all' && !specific) out.push({ key: 'ongoing', sql: 'e.ongoing = 0', args: [] })
  if (!p.showSoldOut) out.push({ key: 'sold', sql: 'e.sold_out = 0', args: [] })
  for (const word of wordsOf(p.q)) {
    // The trigram index needs three characters; shorter words fall back to a scan.
    if (word.length >= 3) out.push({ key: 'q', sql: 'e.id in (select id from events_fts where text match ?)', args: [`"${word}"`] })
    else out.push({ key: 'q', sql: `e.id in (select id from events_fts where text like ?)`, args: [`%${word}%`] })
  }
  return out
}

const csv = (v: unknown) => String(v ?? '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 200)
/** The words of a search. Nobody types more than a dozen, and each one costs a look through the index. */
const wordsOf = (q?: string) => fold(q?.slice(0, 200)).split(' ').filter(Boolean).slice(0, 12)

/** The site's URL query (Turkish keys) as search parameters. Used by the API and by stored alerts. */
export function paramsFromQuery(q: Record<string, unknown>): SearchParams {
  return {
    q: q.q ? String(q.q).slice(0, 200) : undefined,
    cities: csv(q.sehir), cats: csv(q.kategori), subs: csv(q.tur), sellers: csv(q.satici), ids: csv(q.ids),
    artist: q.sanatci ? String(q.sanatci) : undefined,
    venue: q.mekan ? current('venue', String(q.mekan)) : undefined,
    from: q.bas ? String(q.bas) : undefined,
    to: q.bit ? String(q.bit) : undefined,
    priceMax: q.fiyat ? Number(q.fiyat) : undefined,
    multi: q.coklu === '1',
    side: q.yaka ? String(q.yaka) : undefined,
    districts: csv(q.ilce),
    ongoing: q.surekli === '1' ? 'only' : q.surekli === 'hepsi' ? 'all' : 'hide',
    saving: q.ucuz === '1',
    showSoldOut: q.tukenen === '1' || !!q.ids,
    sort: q.sirala === 'fiyat' ? 'price' : q.sirala === 'yeni' ? 'new' : q.sirala === 'populer' ? 'popular' : 'date',
    page: Math.min(Math.max(Math.floor(Number(q.sayfa)) || 1, 1), 10_000),
  }
}

// --- Typo correction -------------------------------------------------------------------------

let termCache: { builtAt: string, terms: { term: string, n: number }[] } | undefined

function vocabulary() {
  const d = db()
  const builtAt = (d.prepare(`select value from meta where key = 'built_at'`).get() as any)?.value ?? ''
  if (termCache?.builtAt !== builtAt) termCache = { builtAt, terms: d.prepare('select term, n from terms').all() as { term: string, n: number }[] }
  return termCache!.terms
}

/** The closest known word to a misspelt one: "sezn" → "sezen". Null when nothing is near enough. */
function nearestTerm(word: string): string | null {
  const max = word.length <= 4 ? 1 : 2
  let best: { term: string, n: number, dist: number } | null = null
  for (const t of vocabulary()) {
    if (Math.abs(t.term.length - word.length) > max) continue
    const dist = editDistance(word, t.term, max)
    if (dist > max) continue
    if (!best || dist < best.dist || (dist === best.dist && t.n > best.n)) best = { ...t, dist }
  }
  return best?.term ?? null
}

/** Replace only the words that match nothing at all. Returns null when nothing could be improved. */
function correctQuery(q: string): string | null {
  const d = db()
  const words = fold(q).split(' ').filter(Boolean)
  let changed = false
  const fixed = words.map((w) => {
    if (w.length < 3) return w
    if (d.prepare('select 1 from events_fts where text match ? limit 1').get(`"${w}"`)) return w
    const near = nearestTerm(w)
    if (near) changed = true
    return near ?? w
  })
  return changed ? fixed.join(' ') : null
}

export function searchEvents(p: SearchParams): ReturnType<typeof runSearch> & { corrected?: string } {
  const result = runSearch(p)
  if (result.total || !p.q) return result
  const corrected = correctQuery(p.q)
  return corrected ? { ...runSearch({ ...p, q: corrected }), corrected } : result
}

/** These events in date order, sold out or not, all at once. */
export const eventsById = (ids: string[]) => (ids.length ? runSearch({ ids, ongoing: 'all', showSoldOut: true, size: ids.length, facets: false }).items : [])

function runSearch(p: SearchParams) {
  const d = db()
  const today = nowLocal().slice(0, 10)
  const from = `${p.from && p.from > today ? p.from : today}T00:00`
  const all = clauses(p)

  // Two shapes of the same search. With an end date, events are matched through their sessions in that window.
  // Without one (most searches), every event with a session still to come qualifies, and the events table alone
  // answers it: no scan of the listings, which is what made the open-ended searches slow.
  const bounded = !!p.to || from.slice(0, 10) > today
  const source = bounded
    ? `events e join (select event_id, min(starts_at) as next_start, count(distinct coalesce(session, starts_at)) as in_range from listings where event_id is not null and starts_at >= ? and starts_at <= ? group by event_id) s on s.event_id = e.id`
    : 'events e'
  const baseArgs: (string | number)[] = bounded ? [from, `${p.to ?? '9999-12-31'}T23:59`] : []
  const always = bounded ? [] : [{ key: 'upcoming', sql: 'e.last_start >= ?', args: [from] }]
  const next = bounded ? 's.next_start' : 'e.first_start'

  const where = (skip: string[] = []) => {
    const used = [...always, ...all.filter(c => !skip.includes(c.key))]
    return { sql: used.length ? `where ${used.map(c => c.sql).join(' and ')}` : '', args: [...baseArgs, ...used.flatMap(c => c.args)] }
  }
  const facet = (column: string, skip: string[]) => {
    const w = where(skip)
    return d.prepare(`select ${column} as value, count(*) as count from ${source} ${w.sql} group by 1 order by 2 desc`).all(...w.args) as { value: string | null, count: number }[]
  }

  const w = where()
  const total = (d.prepare(`select count(*) as n from ${source} ${w.sql}`).get(...w.args) as { n: number }).n
  const order = p.sort === 'price' ? `e.price_min is null, e.price_min, ${next}`
    : p.sort === 'new' ? `e.first_seen desc, ${next}`
    : p.sort === 'popular' ? `e.popularity desc, e.image is null, ${next}, e.id`
    : p.sort === 'saving' ? `e.saving desc, ${next}`
    : `${next}, e.title`
  const size = p.size ?? 60
  // An event whose first session has already passed since the last build shows its next one instead.
  const nextStart = bounded ? 's.next_start' : `case when e.first_start >= ? then e.first_start else coalesce((select min(l.starts_at) from listings l where l.event_id = e.id and l.starts_at >= ?), e.first_start) end`
  // By popularity, a tour takes one place, with its other stops counted on it; otherwise it would fill the page.
  const once = p.sort === 'popular' && !p.q && !p.ids?.length
  const show = 'coalesce(e.act, e.id)'
  const listed = once ? (d.prepare(`select count(distinct ${show}) as n from ${source} ${w.sql}`).get(...w.args) as { n: number }).n : total
  const pages = Math.ceil(listed / size)
  const tour = once ? `, row_number() over (partition by ${show} order by ${order}) as nth, count(*) over (partition by ${show}) - 1 as others, row_number() over (order by ${order}) as place,
      case when e.act like 'a:%' then (select name from artists where slug = substr(e.act, 3)) end as actName` : ''
  const items = d.prepare(`${once ? 'select * from (' : ''}select e.id, e.title, e.cat, e.sub, e.city, e.side, e.venue, e.image, e.sessions, e.price_min as priceMin, e.sellers, e.sold_out as soldOut, e.first_seen as firstSeen, e.saving, e.ongoing, e.district,
      ${nextStart} as nextStart, ${bounded ? 's.in_range' : 'e.sessions'} as inRange${tour}
    from ${source} ${w.sql} ${once ? ') where nth = 1 order by place' : `order by ${order}`} limit ? offset ?`).all(...(bounded ? [] : [from, from]), ...w.args, size, ((p.page ?? 1) - 1) * size)

  const none = { cities: [], cats: [], subs: [], sellers: [], sides: [], districts: [] } as Record<string, { value: string | null, count: number }[]>
  if (p.facets === false) return { total, listed, pages, items, facets: none }

  const sellerCounts: Record<string, number> = {}
  for (const row of facet('e.sellers', ['sellers'])) for (const s of (row.value ?? '').split(',')) if (s) sellerCounts[s] = (sellerCounts[s] ?? 0) + row.count

  return {
    total,
    listed,
    pages,
    items,
    facets: {
      cities: facet('e.city', ['cities']).filter(f => f.value),
      cats: facet('e.cat', ['cats', 'subs']),
      subs: p.cats?.length ? facet(`e.cat || '/' || e.sub`, ['subs']).filter(f => f.value) : [],
      sellers: Object.entries(sellerCounts).map(([value, count]) => ({ value, count })).sort((x, y) => y.count - x.count),
      // Only İstanbul events have a side and district. Their counts ignore the chosen cities and each other,
      // since picking one makes the search İstanbul and drops the other.
      sides: facet('e.side', ['cities', 'side', 'districts']).filter(f => f.value),
      districts: facet('e.district', ['cities', 'side', 'districts']).filter(f => f.value),
    } as Record<string, { value: string | null, count: number }[]>,
  }
}

export function getEvent(address: string) {
  const d = db()
  const id = current('event', address)
  const event = d.prepare(`select id, title, cat, sub, city, side, venue, venue_slug as venueSlug, lat, lon, image, sessions, price_min as priceMin, price_max as priceMax, sellers, sold_out as soldOut, district, ongoing, saving, description, description_source as descriptionSource, first_start as firstStart from events where id = ?`).get(id) as any
  if (!event) return null
  const artists = d.prepare('select a.slug, a.name, a.events from event_artists ea join artists a on a.slug = ea.slug where ea.event_id = ? order by a.events desc limit 12').all(id)
  const listPrice = [...LIST_PRICE_SOURCES].map(s => `'${s}'`).join(',')
  const offers = d.prepare(`select l.source, l.url, coalesce(l.session, l.starts_at) as session, l.starts_at as startsAt, l.venue, l.price_min as priceMin, l.price_max as priceMax, l.sold_out as soldOut, l.detailed, l.suspect, l.series_price as seriesPrice, l.source in (${listPrice}) as listPrice,
      (select f.fetched_at from fetches f where f.source = l.source and f.event_key = l.event_key) as checkedAt,
      case when l.last_seen < ? then l.last_seen end as oldSince
    from listings l where l.event_id = ? and l.starts_at >= ? order by session, l.suspect, l.price_min is null, l.price_min`).all(oldSince(), id, `${nowLocal().slice(0, 10)}T00:00`)
  const changes = d.prepare('select kind, old, new, at from event_changes where event_id = ? order by at desc limit 8').all(id)
  const nearby = event.venueSlug
    ? d.prepare(`select id, title, cat, image, first_start as nextStart, price_min as priceMin, sellers, venue, city, sessions, sold_out as soldOut, saving from events
        where venue_slug = ? and id != ? and ongoing = 0 order by first_start limit 8`).all(event.venueSlug, id)
    : []
  return { event, offers, nearby, similar: similarTo(event), artists, changes, prices: priceHistory(id) }
}

/** Other events of the same kind in the same city that still have tickets: the same show elsewhere first, then the same genre, then the closest date. */
function similarTo(event: { id: string, title: string, cat: string, sub: string | null, city: string | null, venueSlug: string | null, firstStart: string }) {
  if (!event.city || event.cat === 'diger') return []
  const rows = db().prepare(`select id, title, cat, image, first_start as nextStart, price_min as priceMin, sellers, venue, city, sessions, sold_out as soldOut, saving from events
    where city = ? and cat = ? and id != ? and ongoing = 0 and sold_out = 0 and first_start >= ? and (venue_slug is null or venue_slug is not ?)
    order by title = ? desc, sub is ? desc, abs(julianday(first_start) - julianday(?)), id limit 60`)
    .all(event.city, event.cat, event.id, nowLocal(), event.venueSlug, event.title, event.sub, event.firstStart) as { title: string }[]
  // A play on five stages would otherwise fill the row by itself.
  const seen = new Set<string>()
  return rows.filter(r => { const t = fold(r.title); return !seen.has(t) && seen.add(t) }).slice(0, 8)
}

/** Every page worth finding from a search engine, with the day its tickets last changed; a sitemap may hold 50,000. */
export function sitemapPages(): { path: string, changed?: string }[] {
  const d = db()
  const all = <T>(sql: string) => d.prepare(sql).all() as T[]
  const names = (sql: string) => all<{ v: string }>(sql).map(r => r.v)
  const changed = 'coalesce(s.changed_at, e.first_seen)'
  return [
    ...['/', '/?zaman=bugun', '/?zaman=hafta-sonu', '/mekanlar', '/sanatcilar', '/gizlilik',
      ...names('select city as v from events where city is not null group by city having count(*) >= 10 order by count(*) desc').map(c => `/?sehir=${encodeURIComponent(c)}`),
      // Cities where something is on every day.
      ...names('select city as v from events where city is not null group by city having count(*) >= 100 order by count(*) desc').flatMap(c => ['bugun', 'hafta-sonu'].map(w => `/?sehir=${encodeURIComponent(c)}&zaman=${w}`)),
      // One category, in the whole country and in each city that has some of it: "Ankara konserleri". Spelled as in app/utils/landing.ts.
      ...names("select cat as v from events where cat != 'diger' and ongoing = 0 group by cat having count(*) >= 10 order by count(*) desc").map(c => `/?kategori=${c}`),
      ...all<{ city: string, cat: string }>("select city, cat from events where city is not null and cat != 'diger' and ongoing = 0 group by city, cat having count(*) >= 5 order by count(*) desc")
        .map(r => `/?sehir=${encodeURIComponent(r.city)}&kategori=${r.cat}`),
    ].map(path => ({ path })),
    ...all<{ id: string, title: string, city: string | null, changed: string }>(`select e.id, e.title, e.city, ${changed} as changed from events e left join event_state s on s.event_id = e.id order by e.first_start`)
      .map(e => ({ path: eventPath(e), changed: e.changed })),
    ...all<{ slug: string, changed: string }>(`select e.venue_slug as slug, max(${changed}) as changed from events e left join event_state s on s.event_id = e.id where e.venue_slug is not null group by 1 order by count(*) desc`)
      .map(v => ({ path: `/mekan/${v.slug}`, changed: v.changed })),
    ...all<{ slug: string, changed: string }>(`select ea.slug, max(${changed}) as changed from event_artists ea join events e on e.id = ea.event_id left join event_state s on s.event_id = e.id group by 1 order by count(*) desc`)
      .map(a => ({ path: `/sanatci/${a.slug}`, changed: a.changed })),
    ...names(`select distinct pa.slug as v from past_artists pa join past_events p on p.id = pa.event_id where p.cat in (${ACTS}) and pa.slug not in (select slug from artists)`).map(s => ({ path: `/sanatci/${s}` })),
  ].slice(0, 50_000)
}

export function suggest(q: string) {
  const d = db()
  const words = wordsOf(q)
  if (!words.length) return { events: [], venues: [], artists: [] }
  const match = words.map(() => 'text like ?').join(' and ')
  const args = words.map(w => `%${w}%`)
  const events = d.prepare(`select e.id, e.title, e.venue, e.city, e.first_start as nextStart, e.cat from events e
    where e.id in (select id from events_fts where ${match}) order by e.first_start limit 6`).all(...args)
  const has = (name: string) => { const f = fold(name); return words.every(w => f.includes(w)) }
  const venues = (d.prepare('select slug, name, city, events as count from venues order by popularity desc, events desc').all() as { slug: string, name: string, city: string | null, count: number }[]).filter(v => has(v.name)).slice(0, 4)
  const artists = (d.prepare('select slug, name, events as count from artists order by popularity desc, events desc').all() as { slug: string, name: string, count: number }[]).filter(a => has(a.name)).slice(0, 4)
  return { events, venues, artists }
}

export function getMeta() {
  const d = db()
  const cities = d.prepare(`select city as value, count(*) as count from events where city is not null group by city order by count desc`).all()
  const stats = d.prepare(`select count(*) as events, sum(instr(sellers, ',') > 0) as multiSeller from events`).get() as any
  const value = (key: string) => (d.prepare('select value from meta where key = ?').get(key) as any)?.value ?? null
  return { categories: CATEGORIES, sellers: SELLER_LABELS, cities, stats, builtAt: value('built_at'), refreshedAt: value('refreshed_at') }
}

// Kinds of event where a performer is an act with a following. Others name theatres and organisers in that field, whose pages may go.
const ACTS = "'konser', 'standup', 'opera-dans', 'parti', 'festival'"

interface PastEvent { title: string, city: string | null, venue: string | null, startsAt: string }

/** What there is to say about the events matching `where`: the next one, the cheapest ticket, the cities and the sellers. */
function outlook(where: string, slug: string) {
  const d = db()
  const today = `${nowLocal().slice(0, 10)}T00:00`
  const next = d.prepare(`select e.id, e.title, e.city, e.venue, e.cat, e.sub, min(l.starts_at) as startsAt from events e join listings l on l.event_id = e.id and l.starts_at >= ? where ${where} group by e.id order by startsAt limit 1`)
    .get(today, slug) as { id: string, title: string, city: string | null, venue: string | null, cat: string, sub: string | null, startsAt: string } | undefined
  const { price } = d.prepare(`select min(e.price_min) as price from events e where e.sold_out = 0 and ${where}`).get(slug) as { price: number | null }
  const sellers = [...new Set((d.prepare(`select distinct e.sellers from events e where ${where}`).all(slug) as { sellers: string }[]).flatMap(r => r.sellers.split(',')))].filter(Boolean)
  return { next: next ?? null, price, sellers }
}

export function getArtist(slug: string) {
  const d = db()
  const past = d.prepare(`select p.title, p.city, p.venue, p.starts_at as startsAt, p.image, pa.name from past_artists pa join past_events p on p.id = pa.event_id
    where pa.slug = ? and p.cat in (${ACTS}) and p.starts_at < ? order by p.starts_at desc limit 30`).all(slug, nowLocal().slice(0, 10)) as unknown as (PastEvent & { image: string | null, name: string })[]
  const artist = (d.prepare('select slug, name, image, events from artists where slug = ?').get(slug)
    ?? (past[0] && { slug, name: past[0].name, image: past.find(p => p.image)?.image ?? null, events: 0 })) as { slug: string, name: string, image: string | null, events: number } | undefined
  if (!artist) return null
  const cities = d.prepare('select e.city as value, count(*) as count from events e join event_artists ea on ea.event_id = e.id where ea.slug = ? and e.city is not null group by 1 order by 2 desc').all(slug) as { value: string, count: number }[]
  const facts = outlook('e.id in (select event_id from event_artists where slug = ?)', slug)
  const similar = facts.next?.sub
    ? d.prepare(`select a.slug, a.name from artists a where a.slug != ? and a.slug in (select ea.slug from event_artists ea join events e on e.id = ea.event_id where e.cat = ? and e.sub = ?) order by a.events desc, a.slug limit 12`).all(slug, facts.next.cat, facts.next.sub) as { slug: string, name: string }[]
    : []
  return { artist, cities, similar, past: past.map(({ title, city, venue, startsAt }) => ({ title, city, venue, startsAt })), ...facts }
}

export function getVenue(address: string) {
  const d = db()
  const slug = current('venue', address)
  const past = d.prepare('select title, city, venue, starts_at as startsAt from past_events where venue_slug = ? and starts_at < ? order by starts_at desc limit 30').all(slug, nowLocal().slice(0, 10)) as unknown as PastEvent[]
  const venue = (d.prepare('select slug, name, city, lat, lon, events from venues where slug = ?').get(slug)
    ?? (past[0] && { slug, name: past[0].venue, city: past[0].city, lat: null, lon: null, events: 0 })) as { slug: string, name: string, city: string | null, lat: number | null, lon: number | null, events: number } | undefined
  return venue ? { venue, past, ...outlook('e.venue_slug = ?', slug) } : null
}

/** The venues and acts with the most on in a city and/or category, for the links under a list. */
export function popular(city: string | null, cat: string | null) {
  const d = db()
  const where = 'e.ongoing = 0 and (?1 is null or e.city = ?1) and (?2 is null or e.cat = ?2)'
  return {
    venues: d.prepare(`select v.slug, v.name from events e join venues v on v.slug = e.venue_slug where ${where} group by v.slug having count(*) >= 2 order by v.popularity desc, count(*) desc, v.slug limit 24`).all(city, cat) as { slug: string, name: string }[],
    artists: d.prepare(`select a.slug, a.name from events e join event_artists ea on ea.event_id = e.id join artists a on a.slug = ea.slug where ${where} and e.cat in (${ACTS}) group by a.slug order by a.popularity desc, count(*) desc, a.slug limit 24`).all(city, cat) as { slug: string, name: string }[],
  }
}

/** Every venue with something on, by city; every artist, by name. */
export const allVenues = () => db().prepare("select slug, name, coalesce(city, 'Diğer') as city, events from venues order by name").all() as { slug: string, name: string, city: string, events: number }[]
/** An artist's kind is what most of their events are. */
const KINDS = `select slug, cat from (select ea.slug, e.cat, row_number() over (partition by ea.slug order by count(*) desc, e.cat) as nth from event_artists ea join events e on e.id = ea.event_id group by ea.slug, e.cat) where nth = 1`
export const allArtists = () => db().prepare(`select a.slug, a.name, a.events, k.cat from artists a join (${KINDS}) k on k.slug = a.slug order by a.name`).all() as { slug: string, name: string, events: number, cat: string }[]

/** What comes next for each: the poster, the day and the place. */
const nextOf = (where: string) => db().prepare(`select e.title, e.cat, e.image, e.city, e.venue, min(l.starts_at) as startsAt from events e join listings l on l.event_id = e.id and l.starts_at >= ?
  where ${where} group by e.id order by e.ongoing, startsAt limit 1`)
type Next = { title: string, cat: string, image: string | null, city: string | null, venue: string | null, startsAt: string }

/** The most popular artists, of one kind if asked. People in the same play share its poster, so only the first of them is taken. */
export function topArtists(kind: string | null, count = 12) {
  const rows = db().prepare(`select a.slug, a.name, a.events, a.image from artists a join (${KINDS}) k on k.slug = a.slug
    where ?1 is null or k.cat = ?1 order by a.popularity desc, a.events desc, a.slug limit 200`).all(kind) as { slug: string, name: string, events: number, image: string | null }[]
  const next = nextOf('e.id in (select event_id from event_artists where slug = ?)')
  // Their own show's poster before that of a festival they share with twenty others.
  const own = db().prepare(`select e.image from event_artists ea join events e on e.id = ea.event_id where ea.slug = ? and e.image is not null
    order by (select count(*) from event_artists x where x.event_id = e.id), e.popularity desc, e.first_start limit 1`)
  const posters = new Set<string>()
  const out: (typeof rows[number] & { next: Next })[] = []
  for (const a of rows) {
    if (out.length === count) break
    const coming = next.get(nowLocal(), a.slug) as Next | undefined
    const image = (own.get(a.slug) as { image: string } | undefined)?.image ?? a.image
    if (!coming || !image || posters.has(image) || NO_ACT.test(fold(a.name))) continue
    posters.add(image)
    out.push({ ...a, image, next: coming })
  }
  return out
}
// Sellers also name halls and organisers as performers.
const NO_ACT = /\b(sahne|sahnesi|muzesi|merkezi|turlari|etkinlikleri|festivali)\b/

/** The most popular venues, in one city if asked, with what is on next. */
export function topVenues(city: string | null, count = 9) {
  const rows = db().prepare(`select slug, name, city, events from venues where ?1 is null or coalesce(city, 'Diğer') = ?1 order by popularity desc, events desc, slug limit 60`).all(city) as { slug: string, name: string, city: string | null, events: number }[]
  const next = nextOf('e.venue_slug = ?')
  return rows.flatMap((v) => {
    const coming = next.get(nowLocal(), v.slug) as Next | undefined
    return coming ? [{ ...v, next: coming }] : []
  }).slice(0, count)
}

// --- Alerts ----------------------------------------------------------------------------------

const ALERT_KEYS = ['q', 'sehir', 'kategori', 'tur', 'satici', 'fiyat', 'coklu', 'sanatci', 'mekan', 'yaka', 'ilce']

/** Keep only the filters an alert can watch; dates and sorting are dropped. */
export function alertQuery(q: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const k of ALERT_KEYS) if (q[k] != null && String(q[k]).trim()) out[k] = String(q[k])
  return out
}

const MOST_ALERTS = 50

/** Every alert is searched again after each refresh, so a profile can keep only so many, each with a filter it can match. */
export function createAlert(device: string, label: string, query: Record<string, unknown>, link: string): { id: number, existed: boolean } | 'invalid' | 'full' {
  const d = db()
  const wanted = alertQuery(query)
  const clean = JSON.stringify(wanted)
  if (!Object.keys(wanted).length || clean.length > 2000) return 'invalid'
  const existing = d.prepare('select id from alerts where device = ? and query = ?').get(device, clean) as { id: number } | undefined
  if (existing) return { id: existing.id, existed: true }
  if ((d.prepare('select count(*) as n from alerts where device = ?').get(device) as { n: number }).n >= MOST_ALERTS) return 'full'
  const now = new Date().toISOString()
  const r = d.prepare('insert into alerts (device, label, query, link, created_at, seen_at) values (?, ?, ?, ?, ?, ?)').run(device, label.slice(0, 120), clean, /^\/(?!\/)/.test(link) ? link.slice(0, 500) : '/', now, now)
  return { id: Number(r.lastInsertRowid), existed: false }
}

export function listAlerts(device: string) {
  const rows = db().prepare('select id, label, query, link, created_at as createdAt, seen_at as seenAt from alerts where device = ? order by id desc').all(device) as any[]
  return rows.map((a) => {
    const query = JSON.parse(a.query)
    const all = searchEvents({ ...paramsFromQuery(query), size: 1, facets: false })
    const fresh = searchEvents({ ...paramsFromQuery(query), seenAfter: a.seenAt, sort: 'new', size: 12, facets: false })
    return { id: a.id as number, label: a.label as string, link: a.link as string, query, createdAt: a.createdAt as string, seenAt: a.seenAt as string, total: all.total, fresh: fresh.total, items: fresh.items }
  })
}

export function findAlert(device: string, query: Record<string, unknown>) {
  return (db().prepare('select id from alerts where device = ? and query = ?').get(device, JSON.stringify(alertQuery(query))) as { id: number } | undefined)?.id ?? null
}

export const deleteAlert = (device: string, id: number) => db().prepare('delete from alerts where device = ? and id = ?').run(device, id).changes > 0
export const markAlertSeen = (device: string, id: number) => db().prepare('update alerts set seen_at = ? where device = ? and id = ?').run(new Date().toISOString(), device, id).changes > 0

/** Every event id a search matches, without paging. For the map. */
export function matchingEventIds(p: SearchParams): string[] {
  const from = `${p.from && p.from > nowLocal().slice(0, 10) ? p.from : nowLocal().slice(0, 10)}T00:00`
  const to = `${p.to ?? '9999-12-31'}T23:59`
  const used = clauses(p)
  const where = used.length ? `where ${used.map(c => c.sql).join(' and ')}` : ''
  return (db().prepare(`select e.id from events e join (select distinct event_id from listings where event_id is not null and starts_at >= ? and starts_at <= ?) s on s.event_id = e.id ${where}`)
    .all(from, to, ...used.flatMap(c => c.args)) as { id: string }[]).map(r => r.id)
}
