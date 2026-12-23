// The pages made for searches such as "Ankara konserleri": one city, one category, or both.

const PHRASES: Record<string, string> = {
  'konser': 'konserleri', 'tiyatro': 'tiyatro oyunları', 'standup': 'stand-up gösterileri', 'opera-dans': 'opera, bale ve dans gösterileri', 'festival': 'festivalleri',
  'parti': 'partileri', 'cocuk': 'çocuk etkinlikleri', 'atolye': 'atölyeleri', 'spor': 'spor etkinlikleri', 'sergi': 'sergi ve müzeleri', 'film': 'film gösterimleri',
}

/** "Ankara konserleri", "Türkiye tiyatro oyunları", "Ankara etkinlikleri". */
export const landingName = (city: string | null, cat: string | null) => `${city ?? 'Türkiye'} ${(cat && PHRASES[cat]) || 'etkinlikleri'}`

/** The one address of such a page; the sitemap (core/query.ts) spells it the same way. */
export const landingPath = (city: string | null, cat: string | null) => {
  const query = [city && `sehir=${encodeURIComponent(city)}`, cat && `kategori=${encodeURIComponent(cat)}`].filter(Boolean).join('&')
  return query ? `/?${query}` : '/'
}

/** The city and category when the address asks for nothing else, or null. "Diğer" is no subject anyone searches for. */
export function landingOf(query: Record<string, unknown>): { city: string | null, cat: string | null } | null {
  const { sehir, kategori, ...rest } = query
  const one = (v: unknown) => v === undefined || (typeof v === 'string' && v !== '' && !v.includes(','))
  if (Object.keys(rest).length || !one(sehir) || !one(kategori) || (kategori !== undefined && !PHRASES[kategori as string])) return null
  return { city: (sehir as string) ?? null, cat: (kategori as string) ?? null }
}
