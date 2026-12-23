const LIRA = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 })

export const lira = (n: number) => `₺${LIRA.format(Math.round(n))}`

/** Turkish locative suffix with vowel harmony: İzmir'de, Ankara'da, Sinop'ta, Gaziantep'te. */
export function locative(name: string): string {
  const lower = name.toLocaleLowerCase('tr')
  const lastVowel = [...lower].reverse().find(c => 'aeıioöuü'.includes(c)) ?? 'e'
  const vowel = 'eiöü'.includes(lastVowel) ? 'e' : 'a'
  const consonant = 'fstkçşhp'.includes(lower.at(-1)!) ? 't' : 'd'
  return `${name}'${consonant}${vowel}`
}

/** "İstanbul", "İstanbul ve İzmir", "İstanbul, İzmir ve Ankara". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} ve ${names.at(-1)}`
}

/** A Google Maps search by name, which opens the venue's own place page rather than a bare pin. */
export const mapsUrl = (name: string, city?: string | null) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([name, city].filter(Boolean).join(', '))}`

export const SELLER_NAMES: Record<string, string> = { biletix: 'Biletix', passo: 'Passo', bubilet: 'Bubilet', biletinial: 'Biletinial', bugece: 'Bugece', mobilet: 'Mobilet', biletimgo: 'BiletimGO', issanat: 'İş Sanat' }

/** What a visitor can report about an event; the keys are the ones core/reports.ts accepts. */
export const REPORT_LABELS: Record<string, string> = { fiyat: 'Fiyat', tarih: 'Tarih ya da saat', mekan: 'Mekan ya da şehir', iptal: 'Etkinlik iptal', diger: 'Başka bir şey' }

/** "3 saat önce", "dün", "4 gün önce" for an ISO time. */
export function ago(iso: string | null | undefined): string {
  if (!iso) return ''
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000))
  if (minutes < 60) return minutes < 2 ? 'az önce' : `${minutes} dakika önce`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} saat önce`
  const days = Math.round(hours / 24)
  return days === 1 ? 'dün' : `${days} gün önce`
}

/** One sentence for a change the build recorded on an event. */
export function changeText(c: { kind: string, old: string, new: string }): string {
  switch (c.kind) {
    case 'price_drop': return `Fiyat düştü: ${lira(Number(c.old))} → ${lira(Number(c.new))}`
    case 'price_rise': return `Fiyat arttı: ${lira(Number(c.old))} → ${lira(Number(c.new))}`
    case 'sold_out': return 'Biletler tükendi'
    case 'back': return 'Yeniden satışta'
    case 'new_seller': return `${c.new.split(',').map(s => SELLER_NAMES[s] ?? s).join(', ')} de satmaya başladı`
    default: return c.kind
  }
}
