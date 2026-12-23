// The pages made for searches such as "Ankara konserleri": one city, one category, or both; or a city today or this weekend.
import { locative } from './format.ts'

export type When = 'bugun' | 'hafta-sonu'
export interface Landing { city: string | null, cat: string | null, when: When | null }

const PHRASES: Record<string, string> = {
  'konser': 'konserleri', 'tiyatro': 'tiyatro oyunları', 'standup': 'stand-up gösterileri', 'opera-dans': 'opera, bale ve dans gösterileri', 'festival': 'festivalleri',
  'parti': 'partileri', 'cocuk': 'çocuk etkinlikleri', 'atolye': 'atölyeleri', 'spor': 'spor etkinlikleri', 'sergi': 'sergi ve müzeleri', 'film': 'film gösterimleri',
}

/** "Ankara konserleri", "Türkiye tiyatro oyunları", "Ankara hafta sonu etkinlikleri", "Ankara'da bugünkü etkinlikler". */
export const landingName = (city: string | null, cat: string | null, when: When | null = null) =>
  when === 'bugun' ? `${locative(city ?? 'Türkiye')} bugünkü etkinlikler`
  : when ? `${city ?? 'Türkiye'} hafta sonu etkinlikleri`
  : `${city ?? 'Türkiye'} ${(cat && PHRASES[cat]) || 'etkinlikleri'}`

/** The one address of such a page; the sitemap (core/query.ts) spells it the same way. */
export const landingPath = (city: string | null, cat: string | null, when: When | null = null) => {
  const query = [city && `sehir=${encodeURIComponent(city)}`, cat && `kategori=${encodeURIComponent(cat)}`, when && `zaman=${when}`].filter(Boolean).join('&')
  return query ? `/?${query}` : '/'
}

// Everything else that narrows or reorders the list. Any other word in the address (utm_source, fbclid, gclid) is a
// tracker somebody's app added: it changes nothing here, so the page stays the one it is. The page number is handled apart.
const FILTERS = ['q', 'tur', 'satici', 'bas', 'bit', 'fiyat', 'coklu', 'tukenen', 'sirala', 'yaka', 'ilce', 'surekli', 'ucuz', 'gorunum']

/** The city, category and day when the address asks for nothing finer, or null. "Diğer" is no subject anyone searches for. */
export function landingOf(query: Record<string, unknown>): Landing | null {
  const { sehir, kategori, zaman } = query
  const one = (v: unknown) => v === undefined || (typeof v === 'string' && v !== '' && !v.includes(','))
  if (FILTERS.some(k => query[k] !== undefined) || !one(sehir) || !one(kategori) || (kategori !== undefined && !PHRASES[kategori as string])) return null
  if (zaman !== undefined && ((zaman !== 'bugun' && zaman !== 'hafta-sonu') || kategori !== undefined)) return null
  return { city: (sehir as string) ?? null, cat: (kategori as string) ?? null, when: (zaman as When) ?? null }
}
