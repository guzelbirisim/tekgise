// Finds halls that no seller gave coordinates for, in OpenStreetMap (Nominatim).
//
// Its usage policy is strict: https://operations.osmfoundation.org/policies/nominatim/
//  - work that runs on a schedule may send at most 4 requests a minute, one at a time: we send 3;
//  - every answer is stored, "not found" too, and the same question is not repeated for months;
//  - requests name this site, and OpenStreetMap is credited on the map;
//  - it can be switched off or pointed elsewhere without an update: TEKGISE_GEOCODER in data/env. Unset means off.
// Only names and addresses of venues are sent.
import { SITE } from './site.ts'
import { hallKey, ownTokens } from './build.ts'
import { db } from './db.ts'
import { sleep } from './http.ts'
import { kmFromCity } from './places.ts'
import { settled } from './rebuild.ts'
import { cityOf, districtOf, fold } from './text.ts'

const AGENT = `Tekgise/1.0 (+${SITE})`
const PAUSE_MS = 20_000
const PER_RUN = 3
/** Days before a hall that was not found is looked for again. */
const ASK_AGAIN = 120
/** A street longer than this says too little about where on it the hall is. */
const MAX_STREET_KM = 0.6

interface Hit { lat: string, lon: string, name?: string, display_name: string, category?: string, type?: string, boundingbox?: string[] }
export interface Hall { name: string, city: string, address: string | null }

/** "Bekar Sokak No: 23 - Taksim - Beyoğlu / İstanbul" → "Bekar Sokak 23, Beyoğlu, İstanbul"; null when no street is named. */
export function streetQuery(address: string | null, city: string): string | null {
  if (!address) return null
  const parts = address.split(/\s+-\s+|,/).map(p => p.trim()).filter(Boolean)
  const line = parts.find(p => /(sokak|sokağı|sk|cadde|caddesi|cad|cd|bulvar|bulvarı|blv)(?=[\s.:]|$)/i.test(p))
  const street = line?.replace(/^.*?(mahallesi|mah|mh)[.\s]+/i, '').match(/^.*?(sokak|sokağı|sk|caddesi|cadde|cad|cd|bulvarı|bulvar|blv)(?=[\s.:]|$)/i)?.[0]
  if (!street) return null
  const number = line!.match(/no\s*[:.]?\s*(\d+)/i)?.[1]
  const district = parts.at(-1)!.split('/')[0]!.trim()
  return [number ? `${street} ${number}` : street, district === line || fold(district) === fold(city) ? null : district, city].filter(Boolean).join(', ')
}

/** The street as written, then under its other spelling: OpenStreetMap has "Konur Sokağı" and does not find it as "Konur Sokak". Numbered streets have one form. */
export function streetQueries(address: string | null, city: string): string[] {
  const first = streetQuery(address, city)
  if (!first) return []
  const [street, ...rest] = first.split(', ')
  const name = street!.replace(/ \d+$/, '')
  const other = /\d\.? sokak$/i.test(name) ? null : / sokak$/i.test(name) ? name.replace(/sokak$/i, 'Sokağı') : / sokağı$/i.test(name) ? name.replace(/sokağı$/i, 'Sokak') : null
  return other ? [first, [other, ...rest].join(', ')] : [first]
}

const sizeKm = (h: Hit) => {
  const [s, n, w, e] = (h.boundingbox ?? []).map(Number)
  return e == null || w == null ? Infinity : Math.hypot((n! - s!) * 111, (e - w) * 85)
}

/** In the hall's city, and in its district when the address names one. */
function inPlace(h: Hit, hall: Hall): boolean {
  const off = kmFromCity(hall.city, Number(h.lat), Number(h.lon))
  if (off == null || off > 190 || cityOf(h.display_name.replace(/,\s*(\d{5}|Türkiye|Turkey|[^,]* Bölgesi)(?=,|$)/g, '')) !== hall.city) return false
  const district = hall.city === 'İstanbul' ? districtOf(hall.address) : null
  return !district || fold(h.display_name).includes(fold(district))
}

/** The hall itself: a place, not a street or a town, whose name says the same. A one-word name must match in full. */
export function isHall(h: Hit, hall: Hall): boolean {
  if (!h.name || ['highway', 'boundary', 'place', 'railway', 'natural', 'waterway'].includes(h.category ?? '') || !inPlace(h, hall)) return false
  const a = ownTokens(hall.name), b = ownTokens(h.name)
  if (!a.length || !b.length) return fold(hall.name) === fold(h.name)
  const [small, big] = a.length <= b.length ? [a, b] : [b, a]
  return small.every(t => big.includes(t)) && (small.length > 1 || big.length === 1)
}

/** Its address: a house, or a side street short enough to stand for one. Avenues are stored in short pieces, any of which may come back. */
export const isAddress = (h: Hit, hall: Hall) => inPlace(h, hall)
  && (h.type === 'house' || h.category === 'building' || (h.category === 'highway' && /\bsoka(k|gi)\b/.test(fold(h.name)) && sizeKm(h) <= MAX_STREET_KM))

const meta = (key: string) => (db().prepare('select value from meta where key = ?').get(key) as { value: string } | undefined)?.value
let busy = false

/** Asks about the next halls. Called every minute; does nothing unless TEKGISE_GEOCODER is set. */
export async function geocode(pause = PAUSE_MS) {
  const base = process.env.TEKGISE_GEOCODER
  if (!base || busy || Date.now() < Number(meta('geocode:until') ?? 0)) return
  busy = true
  const d = db()
  let asked = 0, found = 0
  const search = async (q: string): Promise<Hit[]> => {
    asked++
    const res = await fetch(`${base.replace(/\/$/, '')}/search?${new URLSearchParams({ q, format: 'jsonv2', limit: '5', countrycodes: 'tr', 'accept-language': 'tr' })}`, { headers: { 'user-agent': AGENT }, signal: AbortSignal.timeout(15_000) })
    // Read before the pause, which outlasts the request's time limit.
    const body = await res.text()
    // The pause belongs to the request, so nothing can follow it too soon.
    await sleep(pause)
    if (!res.ok) throw Object.assign(new Error(`geocoder: HTTP ${res.status}`), { status: res.status })
    return JSON.parse(body) as Hit[]
  }
  try {
    const known = new Set((d.prepare('select key from geocodes where lat is not null or at > ?').all(new Date(Date.now() - ASK_AGAIN * 86400e3).toISOString()) as { key: string }[]).map(r => r.key))
    const halls = d.prepare(`select v.name, v.city, (select l.address from events e join listings l on l.event_id = e.id where e.venue_slug = v.slug and l.address is not null limit 1) as address
      from venues v where v.lat is null and v.city is not null order by v.events desc`).all() as unknown as Hall[]
    for (const hall of halls) {
      const key = hallKey(hall.city, hall.name)
      // An online event is nowhere.
      if (known.has(key) || /\b(online|cevrim ?ici|zoom)\b/.test(fold(hall.name))) continue
      const streets = streetQueries(hall.address, hall.city)
      if (asked && asked + 1 + streets.length > PER_RUN) break
      let hit = (await search(`${hall.name}, ${hall.city}`)).find(h => isHall(h, hall))
      for (const q of streets) hit ??= (await search(q)).find(h => isAddress(h, hall))
      await settled()
      d.prepare('insert or replace into geocodes (key, lat, lon, found, at) values (?, ?, ?, ?, ?)').run(key, hit ? Number(hit.lat) : null, hit ? Number(hit.lon) : null, hit?.display_name ?? null, new Date().toISOString())
      if (hit) found++
      if (asked >= PER_RUN) break
    }
  }
  catch (e: any) {
    // Refused: leave it alone for a day. Anything else (a timeout): an hour.
    const hours = [403, 429].includes(e.status) ? 24 : 1
    d.prepare('insert or replace into meta (key, value) values (?, ?)').run('geocode:until', String(Date.now() + hours * 3600e3))
    console.log('geocode paused for', hours, 'h:', e.message)
  }
  finally { busy = false }
  return asked ? { asked, found } : undefined
}
