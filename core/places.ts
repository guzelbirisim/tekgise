// Repairs for the place data sellers send: coordinates typed without a decimal point, swapped or copied into both
// fields, and cities that contradict the coordinates.
import { cityOf, km } from './text.ts'

// Rough centre of each province's main city. Close enough to tell provinces apart, not to place a venue.
const CENTRES: Record<string, [number, number]> = {
  'Adana': [37.0, 35.32], 'Adıyaman': [37.76, 38.28], 'Afyonkarahisar': [38.76, 30.54], 'Ağrı': [39.72, 43.05], 'Aksaray': [38.37, 34.03],
  'Amasya': [40.65, 35.83], 'Ankara': [39.93, 32.86], 'Antalya': [36.89, 30.7], 'Ardahan': [41.11, 42.7], 'Artvin': [41.18, 41.82],
  'Aydın': [37.85, 27.84], 'Balıkesir': [39.65, 27.88], 'Bartın': [41.63, 32.34], 'Batman': [37.88, 41.13], 'Bayburt': [40.26, 40.23],
  'Bilecik': [40.14, 29.98], 'Bingöl': [38.88, 40.5], 'Bitlis': [38.4, 42.11], 'Bolu': [40.74, 31.61], 'Burdur': [37.72, 30.29],
  'Bursa': [40.19, 29.06], 'Çanakkale': [40.15, 26.41], 'Çankırı': [40.6, 33.62], 'Çorum': [40.55, 34.95], 'Denizli': [37.78, 29.09],
  'Diyarbakır': [37.92, 40.21], 'Düzce': [40.84, 31.16], 'Edirne': [41.68, 26.56], 'Elazığ': [38.67, 39.22], 'Erzincan': [39.75, 39.49],
  'Erzurum': [39.9, 41.27], 'Eskişehir': [39.78, 30.52], 'Gaziantep': [37.07, 37.38], 'Giresun': [40.91, 38.39], 'Gümüşhane': [40.46, 39.48],
  'Hakkari': [37.58, 43.74], 'Hatay': [36.2, 36.16], 'Iğdır': [39.92, 44.05], 'Isparta': [37.76, 30.55], 'İstanbul': [41.02, 28.98],
  'İzmir': [38.42, 27.14], 'Kahramanmaraş': [37.58, 36.94], 'Karabük': [41.2, 32.63], 'Karaman': [37.18, 33.22], 'Kars': [40.6, 43.1],
  'Kastamonu': [41.38, 33.78], 'Kayseri': [38.73, 35.49], 'Kırıkkale': [39.85, 33.51], 'Kırklareli': [41.73, 27.22], 'Kırşehir': [39.15, 34.16],
  'Kilis': [36.72, 37.12], 'Kocaeli': [40.77, 29.92], 'Konya': [37.87, 32.48], 'Kütahya': [39.42, 29.98], 'Malatya': [38.35, 38.31],
  'Manisa': [38.61, 27.43], 'Mardin': [37.31, 40.74], 'Mersin': [36.8, 34.63], 'Muğla': [37.22, 28.36], 'Muş': [38.74, 41.49],
  'Nevşehir': [38.62, 34.71], 'Niğde': [37.97, 34.68], 'Ordu': [40.98, 37.88], 'Osmaniye': [37.07, 36.25], 'Rize': [41.02, 40.52],
  'Sakarya': [40.78, 30.4], 'Samsun': [41.29, 36.33], 'Siirt': [37.93, 41.94], 'Sinop': [42.03, 35.15], 'Sivas': [39.75, 37.02],
  'Şanlıurfa': [37.16, 38.79], 'Şırnak': [37.52, 42.46], 'Tekirdağ': [40.98, 27.51], 'Tokat': [40.31, 36.55], 'Trabzon': [41.0, 39.72],
  'Tunceli': [39.11, 39.55], 'Uşak': [38.68, 29.41], 'Van': [38.5, 43.38], 'Yalova': [40.65, 29.27], 'Yozgat': [39.82, 34.81],
  'Zonguldak': [41.45, 31.79], 'KKTC': [35.2, 33.36],
}

const inTurkey = (lat: number, lon: number) => lat >= 34 && lat <= 43 && lon >= 25 && lon <= 46

/** Shift the decimal point of a coordinate typed without one ("409902813085199" → 40.99...) into [low, high]. */
function rescale(v: number, low: number, high: number): number | null {
  let x = Math.abs(v)
  if (x >= low && x <= high) return x
  if (x <= high) return null
  while (x > high) x /= 10
  return x >= low ? x : null
}

/**
 * Coordinates as a seller sent them, repaired where the mistake is clear, or null.
 * Returns `abroad` for real coordinates outside Turkey and Cyprus: some sellers list concerts in Germany or Macedonia.
 */
export function fixCoords(lat: unknown, lon: unknown): { lat: number, lon: number } | 'abroad' | null {
  const a = Number(lat), b = Number(lon)
  if (lat == null || lon == null || !Number.isFinite(a) || !Number.isFinite(b) || a === 0 || b === 0 || a === b) return null
  if (inTurkey(a, b)) return { lat: a, lon: b }
  if (inTurkey(b, a)) return { lat: b, lon: a }
  // Both numbers are ordinary coordinates, just not Turkish ones.
  if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return 'abroad'
  const ra = rescale(a, 34, 43), rb = rescale(b, 25, 46)
  if (ra != null && rb != null) return { lat: ra, lon: rb }
  return null
}

const CENTRE_LIST = Object.entries(CENTRES)

export function nearestProvince(lat: number, lon: number): { city: string, km: number } {
  let best = { city: '', km: Infinity }
  for (const [city, [a, b]] of CENTRE_LIST) {
    const d = km(lat, lon, a, b)
    if (d < best.km) best = { city, km: d }
  }
  return best
}

/** How far a point is from a province's main city, or null for an unknown province. */
export function kmFromCity(city: string, lat: number, lon: number): number | null {
  const c = CENTRES[city]
  return c ? km(lat, lon, c[0], c[1]) : null
}

// Large provinces put venues up to about 160 km from the main city (Alanya, Bodrum); beyond that the two disagree.
const FAR_KM = 190

/** The province a point is in, or null where two are about as close: their borders are not known here. */
export function provinceAt(lat: number, lon: number): string | null {
  const [first, second] = CENTRE_LIST.map(([city, [a, b]]) => ({ city, km: km(lat, lon, a, b) })).sort((a, b) => a.km - b.km)
  return first!.km <= 70 && second!.km >= first!.km * 1.25 ? first!.city : null
}

/**
 * Settles a city that contradicts the coordinates. When the venue's own name names the city, the coordinates are the
 * mistake and are dropped; when the coordinates sit close to another province's city, the city is the mistake.
 */
export function settlePlace(r: { city: string | null, venue: string, lat: number | null, lon: number | null }) {
  if (r.lat == null || r.lon == null) return
  if (!r.city) { r.city = provinceAt(r.lat, r.lon); return }
  const off = kmFromCity(r.city, r.lat, r.lon)
  if (off == null || off <= FAR_KM) return
  const named = cityOf(r.venue)
  const near = nearestProvince(r.lat, r.lon)
  if (named !== r.city && near.km <= 70) r.city = near.city
  else { r.lat = null; r.lon = null }
}
