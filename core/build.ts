// Turns raw listings into merged events: the same show at the same venue, whoever sells it.
import { actName } from './acts.ts'
import { createHash } from 'node:crypto'
import { settle } from './addresses.ts'
import { CATEGORY_BY_ID, fromSeller, fromTitle, genreFromTitle, notAConcert } from './categories.ts'
import type { Placed } from './categories.ts'
import { db, LIST_PRICE_SOURCES, tx } from './db.ts'
import { logPrices } from './prices.ts'
import { KNOWN_GENRES } from './genres.ts'
import { moveInterest, ratePopularity } from './interest.ts'
import { fixCoords, settlePlace } from './places.ts'
import { cityOf, cleanTitle, districtOf, fold, istanbulSide, km, namedDistrict, NOT_AN_EVENT, nowLocal, slugify, tidy, titleTokens, venueTokens } from './text.ts'

interface Row {
  id: number, event_id: string | null, source: string, event_key: string, title: string, starts_at: string, venue: string, city: string | null
  lat: number | null, lon: number | null, price_min: number | null, price_max: number | null, sold_out: number
  src_cat: string | null, performers: string, image: string | null, district: string | null, description: string | null, series_price: number
  tok: string[], vtok: string[], acronyms: string[], minutes: number, group: number, cat: string | null, suspect: boolean
  /** The session this row belongs to once sellers' differing hours for one show are lined up: the start time shown for it. */
  session: string
  last_seen: string
}

// Which seller's poster and title to prefer when several have the event.
const IMAGE_ORDER = ['bubilet', 'biletinial', 'bugece', 'mobilet', 'biletix', 'passo', 'biletimgo', 'issanat']
const TITLE_ORDER = ['biletix', 'bubilet', 'passo', 'biletinial', 'mobilet', 'bugece', 'biletimgo', 'issanat']
const MAX_MINUTES_APART = 90
const MAX_KM_APART = 1.2
// "Performers" that are placeholders or organisers rather than an act.
const NOT_AN_ARTIST = /^(sanatci|sanatcilar|cesitli|muhtelif|various|bubilet|biletix|passo|tba|surpriz)\b|\b(etkinlikleri|konserleri|organizasyon|organizasyonu|produksiyon|production|productions|yapim|events|entertainment|ajans)$/
// Theatre companies, halls, museums, tour operators and season names that sellers put in the performer field.
const A_PLACE_OR_COMPANY = /\b(fest|gecesi|belediyesi)$|\b(workshop\w*|academy|coffee|cafe theat(er|re)|kultur sanat|tiyatro\w*|sahne\w*|muze\w*|turlari|salonu|festivali|oyunlari|kulubu|akademi\w*|atolye\w*|merkezi|etkinlikleri|organizasyon\w*|sezon|20\d\d)\b/
/** "Ayna Türkiye Turnesi", "Tansu Biçer Etkinlik": the act, then what the seller adds to it. */
const TOUR = /\s+(((türkiye|avrupa|dünya|veda)\s+)?turne(si|['’]?de)?|etkinlik)$/i
// Categories where an event's title is usually just the act's name.
const TITLE_IS_ARTIST = new Set(['konser', 'standup', 'parti', 'festival'])
// One act cannot be on two stages at once, so for these a matching name and hour is enough even when sellers disagree on the hall.
const ONE_ACT = new Set(['konser', 'standup'])
// A seller's price this far below the others for the same session is almost never the same ticket.
const SUSPECT_RATIO = 0.35

/** Identifies one seller's event at one venue. Hand corrections are stored against these keys. */
export const groupKey = (r: { source: string, event_key: string, city: string | null, venue: string }) => `${r.source}|${r.event_key}|${r.city ?? ''}|${fold(r.venue)}`
const idOf = (key: string) => createHash('sha1').update(key).digest('hex').slice(0, 10)
export const titleKey = (title: string) => titleTokens(title).join(' ') || fold(title)

/** The initials a hall may be known by: "House Of Performance" is HOP. */
function acronymsOf(venue: string): string[] {
  const initials = fold(venue).split(' ').map(w => w[0]).join('')
  const starts = [3, 4, 5].filter(n => initials.length >= n).map(n => initials.slice(0, n))
  // "RHM" is the end of "Türkiye İş Bankası Resim Heykel Müzesi". Every "… Kültür Merkezi" ends alike, so those do not count.
  return initials.length > 3 && !initials.endsWith('km') ? [...starts, initials.slice(-3)] : starts
}

/** The words of a hall's name that are more than a place name. */
export const ownTokens = (venue: string) => venueTokens(venue).filter(t => !cityOf(t) && !districtOf(t))

/** What a looked-up location is stored under. */
export const hallKey = (city: string | null, name: string) => `${city ?? ''}|${fold(name)}`

/** Two spellings of one hall share a word that is more than a place name, or one is the other's initials. */
function relatedNames(a: string, b: string): boolean {
  const x = ownTokens(a), y = ownTokens(b)
  return x.some(t => y.includes(t)) || x.some(t => acronymsOf(b).includes(t)) || y.some(t => acronymsOf(a).includes(t))
}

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

/** `loose` also accepts one act at the same hour when sellers disagree on the hall; strict matches are made first. */
const sameSession = (a: Row, b: Row, loose: boolean) =>
  a.source !== b.source
  && Math.abs(a.minutes - b.minutes) <= MAX_MINUTES_APART
  && (!a.city || !b.city || a.city === b.city)
  && sameTitle(a, b)
  && (sameVenue(a, b) || (loose && sameAct(a, b)))

/**
 * One seller naming its own halls: stricter than `sameVenue`, which lets a shared word win across sellers. Here a shared
 * word is often only the chain or the district ("Jolly Joker Atakent" and "Jolly Joker Vadistanbul", "Bakırköy Ego Sahne"
 * and "Bakırköy Butik Sahne"), so one name must contain the other, and neither the coordinates nor the districts in the names may disagree.
 */
function sameHall(a: Row, b: Row): boolean {
  if (a.lat != null && b.lat != null && a.lon != null && b.lon != null && km(a.lat, a.lon, b.lat, b.lon) > MAX_KM_APART) return false
  // "Kadıköy BBS Sahne" is not "Bakırköy Butik Sahne", though BBS is its initials; "Taksim Oda Tiyatrosu" is not
  // "Bakırköy Oda Tiyatrosu"; "Highlights in Istanbul" is not "Highlights in Antalya".
  for (const where of [districtOf, cityOf]) {
    const pa = where(a.venue), pb = where(b.venue)
    if (pa && pb && pa !== pb) return false
  }
  if (!fold(a.venue) || !fold(b.venue)) return true
  if (a.vtok.some(t => b.acronyms.includes(t)) || b.vtok.some(t => a.acronyms.includes(t))) return true
  // Words that only say where ("Kadıköy", "Ankara") name no hall; a name left with nothing else must match in full
  // ("AKM Tiyatro Salonu" is all filler, and still not "Süreyya Opera Sahnesi").
  const own = (r: Row) => r.vtok.filter(t => !cityOf(t) && !districtOf(t))
  const x = own(a), y = own(b)
  if (!x.length || !y.length) return fold(a.venue) === fold(b.venue) || (!x.length && !y.length && a.vtok.every(t => b.vtok.includes(t)))
  const [small, big] = x.length <= y.length ? [x, y] : [y, x]
  return small.every(t => big.includes(t))
}

/**
 * Two of one seller's own events can never be one show when they are at different halls, or when they run at the same
 * hour under different names. Without this, a generic title ("Stand Up Gecesi") chained a dozen clubs into one event.
 */
function sellerClash(a: Row[], b: Row[]): boolean {
  if (a[0]!.source !== b[0]!.source) return false
  const where = (rows: Row[]) => rows.find(r => r.lat != null) ?? rows[0]!
  if (!sameHall(where(a), where(b))) return true
  return a.some(r => b.some(s => r.starts_at.slice(0, 10) === s.starts_at.slice(0, 10) && Math.abs(r.minutes - s.minutes) <= MAX_MINUTES_APART && titleKey(r.title) !== titleKey(s.title)))
}

const minutesOf = (t: string) => Number(t.slice(11, 13)) * 60 + Number(t.slice(14, 16))

/**
 * Sellers disagree about the hour now and then (21:00 against 22:00). On each day, the seller with the most sessions sets
 * the times, and another seller's time joins the one session within reach of it, so their prices are compared.
 */
function alignSessions(list: Row[]) {
  for (const day of Map.groupBy(list, r => r.starts_at.slice(0, 10)).values()) {
    const bySource = [...Map.groupBy(day, r => r.source).values()]
    const times = (rows: Row[]) => [...new Set(rows.map(r => r.starts_at))].sort()
    bySource.sort((a, b) => times(b).length - times(a).length || TITLE_ORDER.indexOf(a[0]!.source) - TITLE_ORDER.indexOf(b[0]!.source))
    const slots = times(bySource[0]!)
    const moved = new Map<string, string>()
    for (const rows of bySource.slice(1)) {
      const own = times(rows)
      const taken = new Set(own.filter(t => slots.includes(t)))
      for (const t of own) {
        if (slots.includes(t)) continue
        const near = slots.filter(s => Math.abs(minutesOf(s) - minutesOf(t)) <= MAX_MINUTES_APART && !taken.has(s))
        if (near.length === 1) { moved.set(`${rows[0]!.source}|${t}`, near[0]!); taken.add(near[0]!) }
        else slots.push(t)
      }
    }
    for (const r of day) r.session = moved.get(`${r.source}|${r.starts_at}`) ?? r.starts_at
  }
}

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
  if (cat === 'konser' && !sub) return notAConcert(title) ?? { cat, sub }
  return { cat, sub }
}

/**
 * Flags prices that are far below what other sellers ask for the same session, and returns the largest gap between sellers
 * in any one session. A seller's single price for all dates says nothing about this session, so it takes no part.
 */
function judgePrices(list: Row[]) {
  let saving = 0
  const bySession = Map.groupBy(list.filter(r => !r.series_price), r => r.session)
  for (const rows of bySession.values()) {
    const perSeller = new Map<string, number>()
    for (const r of rows) if (r.price_min != null && r.price_min > 0) perSeller.set(r.source, Math.min(perSeller.get(r.source) ?? Infinity, r.price_min))
    if (perSeller.size < 2) continue
    const sorted = [...perSeller.values()].sort((a, b) => a - b)
    const reference = sorted.length === 2 ? sorted[1]! : sorted[Math.floor(sorted.length / 2)]!
    for (const r of rows) if (r.price_min != null && r.price_min > 0 && r.price_min < reference * SUSPECT_RATIO) r.suspect = true
    const honest = [...perSeller].filter(([, p]) => p >= reference * SUSPECT_RATIO)
    // A price-list minimum may be a sold-out category: it can be the dearer side of a gap, never the cheaper one.
    const lows = honest.filter(([source]) => !LIST_PRICE_SOURCES.has(source)).map(([, p]) => p)
    if (honest.length >= 2 && lows.length) saving = Math.max(saving, Math.max(...honest.map(([, p]) => p)) - Math.min(...lows))
  }
  return saving
}

/** What the stops of one tour have in common: the act at a concert, else the title without the city. */
function showOf(title: string, cat: string, artists: string[], city: string | null): string {
  if (cat === 'konser' && artists.length === 1) return `a:${artists[0]}`
  const place = fold(city)
  return `t:${titleTokens(title).filter(t => t !== place).join(' ') || titleKey(title)}`
}

/** Open nearly every day over a long stretch: an attraction, not a show. */
function isOngoing(starts: string[]): boolean {
  const days = [...new Set(starts.map(s => s.slice(0, 10)))]
  if (days.length < 14) return false
  const span = (Date.parse(days.at(-1)!) - Date.parse(days[0]!)) / 86400e3 + 1
  return days.length / span >= 0.6
}

/** A seller's catalogue comes in once a day. What was not in it for longer than this is old news, and shown as such. */
export const oldSince = () => new Date(Date.now() - 36 * 3600e3).toISOString()

/**
 * `record: false` rebuilds without logging price and availability changes. The refresh rebuilds after the catalogue and
 * every few hundred details, and those half-done states made prices and sellers flap in the alerts twice a day.
 */
export function build({ record = true, beforeWrite }: { record?: boolean, beforeWrite?: () => void } = {}) {
  const d = db()
  const today = nowLocal().slice(0, 10)
  // What a seller stopped listing goes after four days. While the seller itself cannot be reached its silence says nothing
  // about its events, so they stay for two weeks.
  const daysAgo = (n: number) => new Date(Date.now() - n * 86400e3).toISOString()
  d.prepare(`delete from listings where substr(starts_at, 1, 10) < ?1 or last_seen < ?2
    or (last_seen < ?3 and source in (select source from runs where kind = 'list' and ok = 1 and at >= ?3))`).run(today, daysAgo(14), daysAgo(4))
  const old = oldSince()

  // Dates decades away are typos ("2206-11-09").
  const horizon = `${Number(today.slice(0, 4)) + 3}${today.slice(4)}`
  const rows = (d.prepare('select id, event_id, source, event_key, title, starts_at, venue, city, lat, lon, price_min, price_max, sold_out, src_cat, performers, image, district, description, series_price, last_seen from listings').all() as unknown as Row[])
    .filter((r) => {
      if (NOT_AN_EVENT.test(fold(r.title)) || r.starts_at > horizon) return false
      // Rows stored before the repairs in db.ts get them here too.
      const place = fixCoords(r.lat, r.lon)
      // A concert in Munich or Skopje that a seller also lists.
      if (place === 'abroad' && !r.city) return false
      r.lat = place && place !== 'abroad' ? place.lat : null
      r.lon = place && place !== 'abroad' ? place.lon : null
      r.title = tidy(r.title) || r.title
      r.venue = tidy(r.venue)
      settlePlace(r)
      return true
    })

  // A row with no city takes it from the hall, when every other listing at a hall of that name is in one city.
  const hallCities = new Map<string, Set<string>>()
  for (const r of rows) if (r.city) hallCities.set(fold(r.venue), (hallCities.get(fold(r.venue)) ?? new Set()).add(r.city))
  for (const r of rows) {
    const cities = !r.city && venueTokens(r.venue).length ? hallCities.get(fold(r.venue)) : undefined
    if (cities?.size === 1) r.city = [...cities][0]!
  }

  // A seller's own event at one venue is one group; sessions never split it.
  const groupIndex = new Map<string, number>()
  for (const r of rows) {
    // A venue named after an İstanbul district is in İstanbul, even when the seller gave no city.
    if (!r.city && namedDistrict(r.venue)) r.city = 'İstanbul'
    r.tok = titleTokens(r.title)
    r.vtok = venueTokens(r.venue)
    r.acronyms = acronymsOf(r.venue)
    r.minutes = Number(r.starts_at.slice(11, 13)) * 60 + Number(r.starts_at.slice(14, 16))
    r.cat = fromSeller(r.source, r.src_cat)?.cat ?? null
    r.suspect = false
    r.session = r.starts_at
    const key = groupKey(r)
    if (!groupIndex.has(key)) groupIndex.set(key, groupIndex.size)
    r.group = groupIndex.get(key)!
  }
  const groupKeys = [...groupIndex.keys()]

  const parent = groupKeys.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)))
  const groupRows = Map.groupBy(rows, r => r.group)
  // The groups in each merged event, kept at its root.
  const inside = groupKeys.map((_, i) => [i])
  const unite = (x: number, y: number) => {
    const rx = find(x), ry = find(y)
    parent[rx] = ry
    inside[ry]!.push(...inside[rx]!)
    inside[rx] = []
  }
  const compatible = (x: number, y: number) => !inside[find(x)]!.some(g => inside[find(y)]!.some(h => sellerClash(groupRows.get(g)!, groupRows.get(h)!)))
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
  for (const [x, y] of pairsOf('merge')) if (find(x) !== find(y) && allowed(x, y)) unite(x, y)

  // One seller's listings of one show at one hall are one event, even when it gives each date its own page (Passo does).
  const series = Map.groupBy([...groupRows.keys()], g => { const r = groupRows.get(g)![0]!; return `${r.source}|${r.city ?? ''}|${titleKey(r.title)}` })
  for (const list of series.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const x = list[i]!, y = list[j]!
        const rx = groupRows.get(x)!, ry = groupRows.get(y)!
        if (find(x) !== find(y) && sameHall(rx.find(r => r.lat != null) ?? rx[0]!, ry.find(r => r.lat != null) ?? ry[0]!) && allowed(x, y) && compatible(x, y)) unite(x, y)
      }
    }
  }

  for (const loose of [false, true]) {
    for (const day of byDay.values()) {
      for (let i = 0; i < day.length; i++) {
        for (let j = i + 1; j < day.length; j++) {
          const a = day[i]!, b = day[j]!
          if (find(a.group) !== find(b.group) && sameSession(a, b, loose) && allowed(a.group, b.group) && compatible(a.group, b.group)) unite(a.group, b.group)
        }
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

  const splitPerformers = (r: Row) => (JSON.parse(r.performers || '[]') as string[]).flatMap(p => p.split(/\s*,\s*/))
  const names = new Set(rows.flatMap(splitPerformers).map(p => fold(cleanTitle(p))))
  const catOverrides = new Map((d.prepare('select title_key, cat, sub from cat_overrides').all() as { title_key: string, cat: string, sub: string | null }[]).map(o => [o.title_key, o]))
  interface Built { id: string, title: string, placed: Placed, rows: Row[], artistKey: string | null, performers: string[], artists: string[], venueSlug: string | null, saving: number, keys: string[] }
  const built: Built[] = []
  const merged = [...members.values()].map(list => ({ list, keys: [...new Set(list.map(r => groupKeys[r.group]!))].sort() }))
  // An event's id used to be made from whichever of its keys came first, so any of them may be an old address of it.
  const eventIds = settle('event', merged.map(({ list, keys }) => ({ keys, held: list.flatMap(r => r.event_id ?? []), former: keys.map(idOf), fresh: n => idOf(n ? `${keys[0]}#${n}` : keys[0]!) })))
  for (const [i, { list, keys }] of merged.entries()) {
    const id = eventIds.ids[i]!
    const titleRow = [...list].sort((a, b) => TITLE_ORDER.indexOf(a.source) - TITLE_ORDER.indexOf(b.source) || a.title.length - b.title.length)[0]!
    const title = cleanTitle(titleRow.title)
    const picked = catOverrides.get(titleKey(title))
    const placed = picked ? { cat: picked.cat, sub: picked.sub } : place(list, title)
    const halls = new Set(list.map(r => fold(r.venue)))
    // "Osman Alınca, Samed Behrengi" is two performers; "Ahmet Aslan Solo Konser" is Ahmet Aslan.
    // At a workshop the performer field holds whoever organises it; at an exhibition or a match, its name.
    const performers = ['atolye', 'sergi', 'spor'].includes(placed.cat) ? [] : [...new Map(list.flatMap(splitPerformers)
      .map(p => cleanTitle(p).replace(/\s+((solo|halk|akustik)\s+)?konser(i)?$/i, '').replace(TOUR, ''))
      .filter(p => p.length > 1 && p.length <= 60 && !NOT_AN_ARTIST.test(fold(p)) && !A_PLACE_OR_COMPANY.test(fold(p)) && !halls.has(fold(p)))
      // Some sellers put the event's own name, or a whole billing line, in the performer field. A short title is often
      // the act itself ("Duman"), but only for concerts and the like: a play's name is not a performer.
      .filter(p => fold(p).split(' ').length <= 5 && (titleKey(p) !== titleKey(title) || (titleTokens(title).length <= 3 && TITLE_IS_ARTIST.has(placed.cat))))
      .flatMap(p => actName(p, n => names.has(fold(n))) ?? [])
      .map(p => [fold(p), p])).values()]
    alignSessions(list)
    // Prices are judged with every seller's, but a gap to a price that may have changed since is no saving.
    const all = judgePrices(list), fresh = list.filter(r => r.last_seen >= old)
    const saving = fresh.length === list.length ? all : judgePrices(fresh)
    built.push({ id, title, placed, rows: list, artistKey: fold(performers[0] ?? '') || titleTokens(title).join(' ') || null, performers, artists: [], venueSlug: null, saving, keys })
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

  // Venues: sellers spell the same hall differently, so halls a few steps apart are one when their names are related.
  // Distance alone is not enough: Kadıköy has several clubs in one street.
  interface Venue { slug: string, keys: Set<string>, names: string[], city: string | null, lat: number | null, lon: number | null, events: number }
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
    if (!venue && geo) venue = (venuesByCity.get(city ?? '') ?? []).find(v => v.lat != null && km(v.lat, v.lon!, geo.lat!, geo.lon!) <= 0.12 && v.names.some(n => relatedNames(n, name)))
    if (!venue) {
      let slug = slugify(`${name} ${city ?? ''}`)
      while (venueSlugs.has(slug)) slug += '-2'
      venueSlugs.add(slug)
      venue = { slug, keys: new Set(), names: [], city, lat: geo?.lat ?? null, lon: geo?.lon ?? null, events: 0 }
      venues.push(venue)
      venuesByCity.set(city ?? '', [...(venuesByCity.get(city ?? '') ?? []), venue])
    }
    venueByKey.set(key, venue)
    venue.keys.add(key)
    if (venue.lat == null && geo) { venue.lat = geo.lat; venue.lon = geo.lon }
    venue.names.push(name)
    venue.events++
    b.venueSlug = venue.slug
  }

  // A hall its seller renamed keeps its address; an event that moved to another hall does not bring the old hall's along.
  const hallBefore = new Map((d.prepare('select e.id, v.slug, v.name from events e join venues v on v.slug = e.venue_slug').all() as { id: string, slug: string, name: string }[]).map(h => [h.id, h]))
  const held = new Map<string, string[]>()
  for (const b of built) {
    const was = hallBefore.get(b.id)
    if (b.venueSlug && was && b.rows.some(r => relatedNames(r.venue, was.name))) held.set(b.venueSlug, [...(held.get(b.venueSlug) ?? []), was.slug])
  }
  const venueIds = settle('venue', venues.map(v => ({ keys: [...v.keys], held: held.get(v.slug) ?? [], former: [...new Set(v.names)].map(n => slugify(`${n} ${v.city ?? ''}`)).filter(Boolean), fresh: n => (n ? `${v.slug}-${n + 1}` : v.slug) })))
  const settled = new Map(venues.map((v, i) => [v.slug, venueIds.ids[i]!]))
  for (const v of venues) v.slug = settled.get(v.slug)!
  for (const b of built) if (b.venueSlug) b.venueSlug = settled.get(b.venueSlug)!

  // Halls no seller located, as looked up in OpenStreetMap.
  const looked = new Map((d.prepare('select key, lat, lon from geocodes where lat is not null').all() as { key: string, lat: number, lon: number }[]).map(g => [g.key, g]))
  for (const v of venues) {
    const spot = v.lat == null && v.names.map(n => looked.get(hallKey(v.city, n))).find(Boolean)
    if (spot) { v.lat = spot.lat; v.lon = spot.lon }
  }

  // An artist that some seller filed under a genre keeps that genre everywhere; then the title's own words count, then a looked-up genre.
  const lookedUp = new Map((d.prepare('select slug, sub from artist_genres where sub is not null').all() as { slug: string, sub: string }[]).map(g => [g.slug, g.sub]))
  const genreVotes = new Map<string, string[]>()
  for (const b of built) if (b.placed.cat === 'konser' && b.placed.sub && b.artistKey) genreVotes.set(b.artistKey, [...(genreVotes.get(b.artistKey) ?? []), b.placed.sub])
  for (const b of built) {
    if (b.placed.cat !== 'konser' || b.placed.sub) continue
    const known = (b.artistKey && mostCommon(genreVotes.get(b.artistKey) ?? [])) || genreFromTitle(b.title) || b.artists.map(a => lookedUp.get(a) ?? KNOWN_GENRES.get(a)).find(Boolean)
    if (known) b.placed.sub = known
  }

  const previous = new Map((d.prepare('select event_id, title, price_min, sold_out, sellers, changed_at from event_state').all() as any[]).map(s => [s.event_id as string, s]))
  const nowIso = new Date().toISOString()
  const termCounts = new Map<string, number>()
  let changes = 0
  const savedKeys = new Set((d.prepare('select distinct gkey from favorites').all() as { gkey: string }[]).map(f => f.gkey))

  // A venue keeps one district: the one its sellers' addresses name most, else one its names mention
  // ("Kadıköy Sineması", "Bostancı Gösteri Merkezi"). Events whose seller gave no address take it from there.
  const venueBySlug = new Map(venues.map(v => [v.slug, v]))
  const districtVotes = new Map<string, string[]>()
  for (const b of built) {
    if (!b.venueSlug) continue
    const votes = districtVotes.get(b.venueSlug) ?? []
    for (const r of b.rows) if (r.district && r.city === 'İstanbul') votes.push(r.district)
    districtVotes.set(b.venueSlug, votes)
  }
  const venueDistrict = new Map(venues.filter(v => v.city === 'İstanbul').map(v => [v.slug, mostCommon(districtVotes.get(v.slug) ?? []) ?? districtOf(...v.names)]))
  // A hall whose sellers gave neither is in the district of its nearest neighbour, if that is a short walk away.
  const placedHalls = venues.filter(v => v.lat != null && venueDistrict.get(v.slug))
  for (const v of venues) {
    if (v.city !== 'İstanbul' || v.lat == null || venueDistrict.get(v.slug)) continue
    const near = placedHalls.map(p => ({ slug: p.slug, km: km(v.lat!, v.lon!, p.lat!, p.lon!) })).sort((x, y) => x.km - y.km)[0]
    if (near && near.km <= 0.3) venueDistrict.set(v.slug, venueDistrict.get(near.slug)!)
  }

  beforeWrite?.()
  tx(() => {
    const passed = nowLocal()
    d.prepare(`insert or replace into past_events (id, starts_at, title, cat, city, venue, venue_slug, image)
      select id, last_start, title, cat, city, venue, venue_slug, image from events where last_start < ? and ongoing = 0`).run(passed)
    d.prepare(`insert or replace into past_artists (event_id, slug, name) select ea.event_id, ea.slug, a.name from event_artists ea
      join artists a on a.slug = ea.slug join events e on e.id = ea.event_id where e.last_start < ? and e.ongoing = 0`).run(passed)
    eventIds.save()
    venueIds.save()
    // What was noted about an event under an address it gave up follows it.
    for (const [old, id] of eventIds.moved) {
      d.prepare('update event_changes set event_id = ? where event_id = ?').run(id, old)
      d.prepare('update favorites set event_id = ? where event_id = ?').run(id, old)
      d.prepare('update or ignore reports set event_id = ? where event_id = ?').run(id, old)
      moveInterest(d, 'event', old, id)
    }
    for (const [old, slug] of venueIds.moved) {
      d.prepare('update past_events set venue_slug = ? where venue_slug = ?').run(slug, old)
      moveInterest(d, 'venue', old, slug)
    }
    d.exec('delete from events; delete from events_fts; delete from artists; delete from event_artists; delete from venues; delete from terms; update listings set event_id = null, suspect = 0, session = null;')
    if (record) d.exec('delete from event_state')
    const link = d.prepare('update listings set event_id = ?, suspect = ?, session = ? where id = ?')
    const insert = d.prepare(`insert or replace into events (id, title, cat, sub, city, side, venue, lat, lon, image, first_start, last_start, sessions, price_min, price_max, sellers, sold_out, first_seen, venue_slug, district, ongoing, saving, description, description_source, act)
      values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    const saveState = d.prepare('insert or replace into event_state (event_id, title, price_min, sold_out, sellers, changed_at) values (?, ?, ?, ?, ?, ?)')
    const logChange = d.prepare('insert into event_changes (event_id, title, kind, old, new, at) values (?, ?, ?, ?, ?, ?)')
    const artistImage = new Map<string, string>()
    const artistCount = new Map<string, number>()
    const venueName = new Map(venues.map(v => [v.slug, mostCommon(v.names)!]))
    const index = d.prepare('insert into events_fts (id, text) values (?, ?)')
    for (const b of built) {
      const list = b.rows
      const starts = [...new Set(list.map(r => r.session))].sort()
      const geo = list.find(r => r.lat != null && r.lon != null)
      const city = mostCommon(list.map(r => r.city).filter(Boolean)) ?? null
      const venue = (b.venueSlug && venueName.get(b.venueSlug)) || [...list].sort((a, c) => c.venue.length - a.venue.length)[0]!.venue
      const image = [...list].filter(r => r.image).sort((a, c) => IMAGE_ORDER.indexOf(a.source) - IMAGE_ORDER.indexOf(c.source))[0]?.image ?? null
      // The "from" price comes from sessions still on sale; only a fully sold-out event shows what it cost.
      const honest = list.filter(r => !r.suspect && (!r.sold_out || list.every(x => x.sold_out)))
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
      const istanbul = city === 'İstanbul'
      const district = istanbul ? mostCommon(list.map(r => r.district).filter(Boolean)) ?? (b.venueSlug && venueDistrict.get(b.venueSlug)) ?? districtOf(...list.map(r => r.venue)) : null
      const hall = b.venueSlug ? venueBySlug.get(b.venueSlug) : undefined
      // Sellers that send no coordinates get the hall's, known from the others.
      const point = geo ?? hall
      const side = istanbul ? istanbulSide(point?.lat, point?.lon, district) : null
      insert.run(b.id, b.title, cat, sub, city, side, venue, point?.lat ?? null, point?.lon ?? null, image,
        starts[0]!, starts.at(-1)!, starts.length, priceMin, highs.length ? Math.max(...highs) : null,
        sellers, soldOut, seen, b.venueSlug, district,
        isOngoing(starts) ? 1 : 0, saving, described?.description ?? null, described?.source ?? null, showOf(b.title, cat, b.artists, city))

      // What changed since the last build feeds the price and availability alerts.
      const was = record ? previous.get(b.id) : undefined
      if (was) {
        const note = (kind: string, old: unknown, now: unknown) => { logChange.run(b.id, b.title, kind, String(old ?? ''), String(now ?? ''), nowIso); changes++ }
        if (was.price_min != null && priceMin != null && priceMin < was.price_min * 0.97) note('price_drop', was.price_min, priceMin)
        if (was.price_min != null && priceMin != null && priceMin > was.price_min * 1.03) note('price_rise', was.price_min, priceMin)
        if (!was.sold_out && soldOut) note('sold_out', '', '')
        if (was.sold_out && !soldOut) note('back', '', '')
        const gained = sellers.split(',').filter(s => !String(was.sellers).split(',').includes(s))
        if (gained.length) note('new_seller', '', gained.join(','))
      }
      const same = was && was.title === b.title && was.price_min === priceMin && was.sold_out === soldOut && was.sellers === sellers
      if (record) saveState.run(b.id, b.title, priceMin, soldOut, sellers, same ? was.changed_at ?? seen : was ? nowIso : seen)

      for (const slug of new Set(b.artists)) {
        d.prepare('insert or ignore into event_artists (event_id, slug) values (?, ?)').run(b.id, slug)
        artistCount.set(slug, (artistCount.get(slug) ?? 0) + 1)
        if (image && !artistImage.has(slug)) artistImage.set(slug, image)
      }
      const text = fold([...new Set(list.map(r => r.title))].join(' ') + ' ' + b.performers.join(' ') + ' ' + [...new Set(list.map(r => r.venue))].join(' ') + ' ' + (city ?? ''))
      index.run(b.id, text)
      for (const term of new Set(text.split(' '))) if (term.length >= 3) termCounts.set(term, (termCounts.get(term) ?? 0) + 1)
      for (const r of list) link.run(b.id, r.suspect ? 1 : 0, r.session, r.id)
      for (const key of b.keys) if (savedKeys.has(key)) d.prepare('update favorites set event_id = ?, title = ? where gkey = ?').run(b.id, b.title, key)
    }
    const addTerm = d.prepare('insert into terms (term, n) values (?, ?)')
    for (const [term, n] of termCounts) addTerm.run(term, n)
    for (const [slug, count] of artistCount) d.prepare('insert or replace into artists (slug, name, image, events) values (?, ?, ?, ?)').run(slug, mostCommon(artistNames.get(slug)!)!, artistImage.get(slug) ?? null, count)
    for (const v of venues) d.prepare('insert or replace into venues (slug, name, city, lat, lon, events) values (?, ?, ?, ?, ?, ?)').run(v.slug, venueName.get(v.slug)!, v.city, v.lat, v.lon, v.events)
    ratePopularity(d)
    d.prepare('delete from event_changes where at < ?').run(new Date(Date.now() - 45 * 86400e3).toISOString())
    if (record) logPrices(nowIso)
    d.prepare('insert or replace into meta (key, value) values (?, ?)').run('built_at', nowIso)
  })

  return { listings: rows.length, events: built.length, multiSeller: built.filter(b => new Set(b.rows.map(r => r.source)).size > 1).length, artists: artistNames.size, venues: venues.length, changes }
}
