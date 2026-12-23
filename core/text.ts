// Text normalisation shared by the connectors, the matcher and search.
import { ISTANBUL_DISTRICTS, ISTANBUL_NEIGHBOURHOODS, sideOfDistrict } from './istanbul.ts'

/** Lower-case with Turkish rules and fold Turkish letters to ASCII, so "İSTANBUL", "istanbul" and "Istanbul" compare equal. */
export function fold(s: string | null | undefined): string {
  if (!s) return ''
  let known = folded.get(s)
  if (known === undefined) {
    // A rebuild folds the same few thousand names hundreds of thousands of times.
    if (folded.size >= 50_000) folded.clear()
    if (s.length > 300) return foldAnew(s)
    folded.set(s, known = foldAnew(s))
  }
  return known
}
const folded = new Map<string, string>()

function foldAnew(s: string): string {
  return s
    // Some sellers send decomposed letters ("s" + combining cedilla); compose them first.
    .normalize('NFC')
    .replace(/İ/g, 'i').replace(/I/g, 'i')
    .toLowerCase()
    .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[âàá]/g, 'a').replace(/[îíì]/g, 'i').replace(/[ûúù]/g, 'u').replace(/[éèê]/g, 'e')
    .replace(/[’'`´]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** "Sezen Aksu" → "sezen-aksu", for URLs. */
export const slugify = (s: string) => fold(s).replace(/ /g, '-')

const TITLE_FILLER = new Set(['konseri', 'konser', 'biletleri', 'bileti', 'bilet', 'tiyatro', 'oyunu', 'gosterisi', 'gosteri', 'stand', 'up', 'standup', 'ile', 've', 'the', 'live', 'canli', 'sahne', 'sahnede', 'sunar', 'tek', 'kisilik', 'muzikali', 'muzikal'])
const VENUE_FILLER = new Set(['sahne', 'sahnesi', 'salonu', 'salon', 'kultur', 'merkezi', 'sanat', 'belediyesi', 'bel', 'bld', 'buyuksehir', 'akm', 'aksm', 'km', 'tiyatrosu', 'tiyatro', 'ataturk', 'konser', 'gosteri', 'kongre', 've', 'the', 'hall', 'performance', 'acik', 'hava', 'acikhava', 'devlet', 'universitesi', 'otel', 'hotel', 'avm', 'kulturmerkezi'])

export function titleTokens(s: string): string[] {
  const tokens = fold(s).split(' ').filter(t => t.length > 1 && !TITLE_FILLER.has(t))
  if (tokens.length) return tokens
  // Titles made of single letters ("O.M.G") would otherwise have nothing to compare.
  const squeezed = fold(s).replace(/ /g, '')
  return squeezed ? [squeezed] : []
}
/** Things sellers list that are not a show: season tickets, memberships, gift cards, car parks, boat hire, transfers, their own tests. Matched on the folded title. */
export const NOT_AN_EVENT = /\b(kombine\w*|sezon kart\w*|bipuan|hediye (ceki|kart\w*)|gift card|otopark\w*|yillik abonelik|uyelik program\w*|yat kiralama)\b|^ani bileti$|^transfer .*\bturu$|^test( etkinligi\b.*)?$/

export const venueTokens = (s: string) => fold(s).split(' ').filter(t => t.length > 1 && !VENUE_FILLER.has(t))

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' }

/**
 * A seller's name for a show or a hall as plain text: HTML entities decoded (some arrive encoded twice, "&amp;amp;"),
 * invisible padding removed (no-break and zero-width spaces, the Hangul filler one seller pads names with) and
 * whitespace, newlines included, collapsed.
 */
/** A numeric character reference as text; anything outside Unicode becomes U+FFFD instead of throwing. */
const codePoint = (n: number) => (Number.isInteger(n) && n >= 0 && n <= 0x10FFFF ? String.fromCodePoint(n) : '�')

export function tidy(raw: string | null | undefined): string {
  let s = raw ?? ''
  for (let i = 0; i < 2 && /&(#\d+|#x[\da-f]+|[a-z]+);/i.test(s); i++) {
    s = s.replace(/&(#\d+|#x[\da-f]+|[a-z]+);/gi, (m, e: string) => e[0] === '#'
      ? codePoint(e[1]?.toLowerCase() === 'x' ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1)))
      : ENTITIES[e.toLowerCase()] ?? m)
  }
  return s.replace(/[\u00A0\u2000-\u200B\u202F\u3164\uFEFF]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Tidy a seller's title for display: drop "| İstanbul" tails and shouting. */
export function cleanTitle(raw: string): string {
  let t = raw.replace(/\s+/g, ' ').trim()
  t = t.replace(/\s*[|]\s*[^|]{2,24}$/u, m => (cityOf(m) ? '' : m)).trim()
  const letters = t.replace(/[^\p{L}]/gu, '')
  if (letters.length > 6 && letters === letters.toLocaleUpperCase('tr')) {
    t = t.toLocaleLowerCase('tr').replace(/(^|[\s\-–:("'/&])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('tr'))
  }
  return t
}

export const PROVINCES = ['Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Amasya', 'Ankara', 'Antalya', 'Ardahan', 'Artvin', 'Aydın', 'Balıkesir', 'Bartın', 'Batman', 'Bayburt', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum', 'Denizli', 'Diyarbakır', 'Düzce', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkari', 'Hatay', 'Iğdır', 'Isparta', 'İstanbul', 'İzmir', 'Kahramanmaraş', 'Karabük', 'Karaman', 'Kars', 'Kastamonu', 'Kayseri', 'Kırıkkale', 'Kırklareli', 'Kırşehir', 'Kilis', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa', 'Mardin', 'Mersin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Osmaniye', 'Rize', 'Sakarya', 'Samsun', 'Siirt', 'Sinop', 'Sivas', 'Şanlıurfa', 'Şırnak', 'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Uşak', 'Van', 'Yalova', 'Yozgat', 'Zonguldak', 'KKTC']

// Districts and alternative spellings that sellers use in place of a province.
const ALIASES: Record<string, string> = {
  'afyon': 'Afyonkarahisar', 'antep': 'Gaziantep', 'urfa': 'Şanlıurfa', 'maras': 'Kahramanmaraş', 'izmit': 'Kocaeli', 'adapazari': 'Sakarya', 'antakya': 'Hatay', 'iskenderun': 'Hatay', 'icel': 'Mersin',
  'alanya': 'Antalya', 'belek': 'Antalya', 'kemer': 'Antalya', 'side': 'Antalya', 'manavgat': 'Antalya', 'kas': 'Antalya',
  'bodrum': 'Muğla', 'fethiye': 'Muğla', 'marmaris': 'Muğla', 'datca': 'Muğla', 'gocek': 'Muğla',
  'cesme': 'İzmir', 'alacati': 'İzmir', 'urla': 'İzmir', 'kusadasi': 'Aydın', 'didim': 'Aydın',
  'ayvalik': 'Balıkesir', 'edremit': 'Balıkesir', 'bandirma': 'Balıkesir', 'gebze': 'Kocaeli', 'corlu': 'Tekirdağ', 'luleburgaz': 'Kırklareli',
  'girne': 'KKTC', 'lefkosa': 'KKTC', 'gazimagusa': 'KKTC', 'magusa': 'KKTC', 'kibris': 'KKTC', 'kuzey kibris': 'KKTC',
}
const BY_FOLD = new Map<string, string>(PROVINCES.map(p => [fold(p), p]))
for (const [k, v] of Object.entries(ALIASES)) BY_FOLD.set(k, v)

/** Find a province in free text such as "İstanbul Avrupa", "Istanbul" or "Bonus Parkorman | Maslak | İstanbul - Passo". */
export function cityOf(raw: string | null | undefined): string | null {
  const f = fold(raw)
  if (!f) return null
  const exact = BY_FOLD.get(f)
  if (exact) return exact
  const words = f.split(' ')
  // Prefer the last mention: addresses and titles end with the province.
  for (let i = words.length - 1; i >= 0; i--) {
    const two = i > 0 ? BY_FOLD.get(`${words[i - 1]} ${words[i]}`) : undefined
    if (two) return two
    const one = BY_FOLD.get(words[i]!)
    if (one) return one
  }
  return null
}

const DISTRICT_BY_FOLD = new Map<string, string>([...Object.values(ISTANBUL_DISTRICTS).flat().map(n => [fold(n), n] as const), ['eyup', 'Eyüpsultan']])
const NEIGHBOURHOOD_BY_FOLD = new Map(Object.entries(ISTANBUL_NEIGHBOURHOODS))

function lastMention(names: Map<string, string>, texts: (string | null | undefined)[]): string | null {
  for (const text of texts) {
    const words = fold(text).split(' ')
    for (let i = words.length - 1; i >= 0; i--) {
      const hit = names.get(words[i]!)
      if (hit) return hit
    }
  }
  return null
}

/**
 * The İstanbul district named in an address or venue name, such as "Maslak, Büyükdere Cd. No: 263, 34475 SARIYER/İstanbul".
 * Last mention wins, and a district name wins over a neighbourhood ("Bostancı" → Kadıköy). Only meaningful for
 * venues already known to be in İstanbul: some neighbourhood names exist in other cities too.
 */
export function districtOf(...texts: (string | null | undefined)[]): string | null {
  return lastMention(DISTRICT_BY_FOLD, texts) ?? lastMention(NEIGHBOURHOOD_BY_FOLD, texts)
}

/** Only real district names, which are safe to take as proof that a venue is in İstanbul. */
export const namedDistrict = (...texts: (string | null | undefined)[]) => lastMention(DISTRICT_BY_FOLD, texts)

/** Sellers' descriptions arrive as HTML; this keeps the words and the paragraph breaks. */
export function plainText(html: string | null | undefined): string | null {
  if (!html) return null
  const text = html
    .replace(/<\s*(br|\/p|\/div|\/li|\/h\d)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, '\'').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => codePoint(Number(n)))
    .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  return text.length >= 20 ? text : null
}

/** Edit distance, capped: returns max + 1 as soon as the words are further apart than max. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  let prev2: number[] | undefined
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
      // Swapped neighbours ("tarakn") count as one mistake.
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j]!, (prev2?.[j - 2] ?? Infinity) + 1)
      best = Math.min(best, cur[j]!)
    }
    if (best > max) return max + 1
    prev2 = prev
    prev = cur
  }
  return prev[b.length]!
}

// The Bosphorus, south to north, as [latitude, longitude] points along the middle of the water. South of the first
// point the strait opens into the Marmara, where everything east of the old city is the Asian shore.
const BOSPHORUS: [number, number][] = [[41.0, 28.995], [41.025, 29.005], [41.045, 29.025], [41.07, 29.045], [41.085, 29.058], [41.11, 29.062], [41.14, 29.075], [41.18, 29.085], [41.23, 29.13]]

/** The strait's longitude at a latitude, by straight lines between the points above. */
function bosphorusAt(lat: number): number {
  if (lat <= BOSPHORUS[0]![0]) return BOSPHORUS[0]![1]
  for (let i = 1; i < BOSPHORUS.length; i++) {
    const [la, lo] = BOSPHORUS[i]!, [pla, plo] = BOSPHORUS[i - 1]!
    if (lat <= la) return plo + (lo - plo) * (lat - pla) / (la - pla)
  }
  return BOSPHORUS.at(-1)![1]
}

/**
 * Which side of the Bosphorus an İstanbul venue is on: from its district when known, else from where it lies against
 * the strait. A single longitude cutoff put Kadıköy (29.02) in Europe and Sarıyer (29.05) in Asia.
 */
export const istanbulSide = (lat: number | null | undefined, lon: number | null | undefined, district?: string | null) =>
  sideOfDistrict(district) ?? (lat == null || lon == null ? null : lon < bosphorusAt(lat) ? 'Avrupa' : 'Anadolu')

/** "2026-10-17T21:00" in Europe/Istanbul for a Date or epoch. */
export function localIso(d: Date | number | string): string {
  const date = d instanceof Date ? d : new Date(d)
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short' }).format(date).replace(' ', 'T')
}

export const nowLocal = () => localIso(new Date())

export function km(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180
  const x = (bLon - aLon) * rad * Math.cos(((aLat + bLat) / 2) * rad)
  const y = (bLat - aLat) * rad
  return Math.sqrt(x * x + y * y) * 6371
}
