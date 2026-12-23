// Our own category tree, and the rules that place a seller's listing into it.
import { fold } from './text.ts'

export interface Category { id: string, label: string, icon: string, hue: number, subs: Record<string, string> }

export const CATEGORIES: Category[] = [
  { id: 'konser', label: 'Konser', icon: 'ph:microphone-stage-fill', hue: 42, subs: { pop: 'Pop', rock: 'Rock', alternatif: 'Alternatif', rap: 'Rap / Hip-hop', elektronik: 'Elektronik', thm: 'Türk halk / sanat', arabesk: 'Arabesk', caz: 'Caz / Blues', klasik: 'Klasik', metal: 'Metal', dunya: 'Dünya müziği', tribute: 'Tribute / Anma' } },
  { id: 'tiyatro', label: 'Tiyatro', icon: 'ph:mask-happy-fill', hue: 350, subs: { oyun: 'Oyun', muzikal: 'Müzikal' } },
  { id: 'standup', label: 'Stand-up', icon: 'ph:smiley-wink-fill', hue: 18, subs: {} },
  { id: 'opera-dans', label: 'Opera, bale, dans', icon: 'ph:person-simple-tai-chi-fill', hue: 300, subs: { opera: 'Opera', bale: 'Bale / Dans' } },
  { id: 'festival', label: 'Festival', icon: 'ph:tent-fill', hue: 140, subs: {} },
  { id: 'parti', label: 'Parti, gece', icon: 'ph:disco-ball-fill', hue: 270, subs: {} },
  { id: 'cocuk', label: 'Çocuk, aile', icon: 'ph:balloon-fill', hue: 195, subs: { oyun: 'Çocuk oyunu', gosteri: 'Gösteri', deneyim: 'Deneyim' } },
  { id: 'atolye', label: 'Atölye, eğitim', icon: 'ph:paint-brush-fill', hue: 85, subs: { atolye: 'Atölye', seminer: 'Seminer' } },
  { id: 'spor', label: 'Spor', icon: 'ph:soccer-ball-fill', hue: 160, subs: { futbol: 'Futbol', basketbol: 'Basketbol' } },
  { id: 'sergi', label: 'Sergi, müze', icon: 'ph:frame-corners-fill', hue: 220, subs: {} },
  { id: 'film', label: 'Film gösterimi', icon: 'ph:film-strip-fill', hue: 205, subs: {} },
  { id: 'diger', label: 'Diğer', icon: 'ph:ticket-fill', hue: 250, subs: {} },
]
export const CATEGORY_BY_ID = new Map(CATEGORIES.map(c => [c.id, c]))

export interface Placed { cat: string, sub: string | null }
const at = (cat: string, sub: string | null = null): Placed => ({ cat, sub })

const BILETIX: Record<string, Placed> = {
  'tiyatro$ART': at('tiyatro', 'oyun'), 'muzikal$ART': at('tiyatro', 'muzikal'), 'stand_up$ART': at('standup'), 'bale_dans$ART': at('opera-dans', 'bale'), 'opera$ART': at('opera-dans', 'opera'), 'gosteri$ART': at('diger'), 'other$ART': at('tiyatro'),
  'pop$MUSIC': at('konser', 'pop'), 'rock$MUSIC': at('konser', 'rock'), 'alternatif$MUSIC': at('konser', 'alternatif'), 'rap_hiphop$MUSIC': at('konser', 'rap'), 'turksanat_halkmuzik$MUSIC': at('konser', 'thm'), 'klasik$MUSIC': at('konser', 'klasik'), 'jazz$MUSIC': at('konser', 'caz'), 'dunya_muzik$MUSIC': at('konser', 'dunya'), 'dans_elektronik$MUSIC': at('konser', 'elektronik'), 'metal$MUSIC': at('konser', 'metal'), 'arabesk$MUSIC': at('konser', 'arabesk'), 'party$MUSIC': at('parti'), 'festival$MUSIC': at('festival'), 'other$MUSIC': at('konser'),
  'tiyatro$FAMILY': at('cocuk', 'oyun'), 'gosteri$FAMILY': at('cocuk', 'gosteri'), 'attractioncenter$FAMILY': at('cocuk', 'deneyim'),
  'atolye$OTHER': at('atolye', 'atolye'), 'muze$OTHER': at('sergi'), 'sergi$OTHER': at('sergi'), 'fuar$OTHER': at('sergi'), 'egitim$OTHER': at('atolye', 'seminer'), 'konferans$OTHER': at('atolye', 'seminer'), 'mebonayliegitim$OTHER': at('atolye', 'seminer'),
  'basketbol$SPORT': at('spor', 'basketbol'), 'futbol$SPORT': at('spor', 'futbol'),
}
const BILETIX_TOP: Record<string, Placed> = { ART: at('tiyatro'), MUSIC: at('konser'), FAMILY: at('cocuk'), OTHER: at('diger'), SPORT: at('spor'), MUSEUM: at('sergi') }

const BILETINIAL: Record<string, Placed> = { 'muzik': at('konser'), 'tiyatro': at('tiyatro'), 'opera-bale': at('opera-dans'), 'etkinlik': at('diger'), 'egitim': at('atolye'), 'stand-up': at('standup'), 'gosteri': at('diger'), 'senfoni': at('konser', 'klasik'), 'spor': at('spor') }

// Genre words that sellers use freely; matched against the folded label.
const GENRE_WORDS: [RegExp, Placed][] = [
  [/\b(film|sinema)\b/, at('film')],
  [/\bpop rock\b/, at('konser')],
  [/\bfutbol\b/, at('spor', 'futbol')], [/\bbasket/, at('spor', 'basketbol')], [/\b(spor|voleybol|tenis|gures|e spor|espor)\b/, at('spor')],
  [/\bstand ?up\b|\bkomedi\b/, at('standup')],
  [/\bfestival\b/, at('festival')],
  [/\b(cocuk|aile)\b/, at('cocuk')],
  [/\b(atolye|workshop|egitim|seminer|konferans)\b/, at('atolye')],
  [/\b(opera)\b/, at('opera-dans', 'opera')], [/\b(bale|dans)\b/, at('opera-dans', 'bale')],
  [/\bmuzikal\b/, at('tiyatro', 'muzikal')], [/\b(tiyatro|sahne|performans)\b/, at('tiyatro')],
  [/\b(sergi|muze|museum)\b/, at('sergi')],
  [/\b(classical|klasik|senfoni)\b/, at('konser', 'klasik')], [/\b(jazz|caz|blues)\b/, at('konser', 'caz')],
  [/\b(hip hop|rap|r b)\b/, at('konser', 'rap')], [/\bmetal\b/, at('konser', 'metal')], [/\brock\b/, at('konser', 'rock')], [/\b(indie|alternatif|alternative)\b/, at('konser', 'alternatif')], [/\bpop\b/, at('konser', 'pop')],
  [/\b(house|techno|tekno|trance|disco|electronic|elektronik|drum|bass|afro|club|party|parti)\b/, at('parti')],
  [/\b(muzik|konser|music|concert)\b/, at('konser')],
]

function byWords(label: string): Placed | null {
  const f = fold(label)
  for (const [re, p] of GENRE_WORDS) if (re.test(f)) return p
  return null
}

/** Rule 1: the seller's own label. */
export function fromSeller(source: string, srcCat: string | null): Placed | null {
  if (!srcCat) return null
  if (source === 'biletix') return BILETIX[srcCat] ?? BILETIX_TOP[srcCat.split('$')[1] ?? ''] ?? null
  if (source === 'biletinial') return BILETINIAL[srcCat] ?? null
  // Bugece is a nightlife seller: a genre we do not recognise is still a night out.
  if (source === 'bugece') return byWords(srcCat) ?? at('parti')
  return byWords(srcCat)
}

const TITLE_RULES: [RegExp, Placed][] = [
  [/\b(sergi\w*|muze\w*|exhibition|immersive|deneyim muzesi|dijital sanat)\b/, at('sergi')],
  [/\bstand ?up\b/, at('standup')],
  [/\b(senfoni|orkestra\w*|filarmoni|candlelight|candela|kuartet|quartet|resital\w*|piyano|oda muzigi)\b/, at('konser', 'klasik')],
  [/\b(tribute|anma|sarkilari)\b/, at('konser', 'tribute')],
  [/\bmuzikal\w*\b/, at('tiyatro', 'muzikal')],
  [/\b(cocuk|cocuklar|masal)\b/, at('cocuk')],
  [/\b(atolye\w*|workshop)\b/, at('atolye', 'atolye')],
  [/\b(festival\w*|fest)\b/, at('festival')],
  [/\b(b2b|dj|techno|afterparty|party|parti)\b/, at('parti')],
  [/\b(opera\w*)\b/, at('opera-dans', 'opera')], [/\b(bale\w*)\b/, at('opera-dans', 'bale')],
  [/\b(sergi\w*|muze\w*)\b/, at('sergi')],
  [/\b(film gosterimi|film kulubu|sinema geceleri)\b/, at('film')],
  [/\bquiz night\b|\byilbasi (eglencesi|partisi|balosu)\b/, at('parti')],
  [/\b(konferans\w*|seminer\w*|speaking club|english speaking|sohbetleri|soylesi\w*)\b/, at('atolye', 'seminer')],
  [/\bbisiklet (turu|kervani|kampi|treni)\b|\bgo kart\w*\b|\bpilates\b/, at('spor')],
  [/\bboyama etkinligi\b/, at('atolye', 'atolye')],
  [/\b(akvaryum|dolphinarium)\b/, at('cocuk', 'deneyim')],
  [/\bfuari\b/, at('sergi')],
  [/\b(gala yemegi|yilbasi yemegi|dinner dance|kiz kiza|yilbasi (etkinligi|gecesi|ozel gecesi))\b/, at('parti')],
]

// Workshops and parties that sellers file under music.
const WORKSHOP = /\b(atolye\w*|workshop|yas grubu)\b/
const NIGHT_OUT = /\b(parti|partisi|party|karaoke|kiz kiza|girls night|new years? eve|happy new year|yilbasi (eglencesi|balosu|galasi|etkinligi|gecesi|programi|gazinosu))\b/

/** A "concert" that its title says is something else. */
export function notAConcert(title: string): Placed | null {
  const f = fold(title)
  if (WORKSHOP.test(f)) return at('atolye', 'atolye')
  return NIGHT_OUT.test(f) && !/\bkonser/.test(f) ? at('parti') : null
}

// Music words that name a genre outright; the first match wins.
const TITLE_GENRES: [RegExp, string][] = [
  [/\barabesk\b/, 'arabesk'],
  // Yeni Türkü is a band.
  [/(?<!\byeni )\bturku\w*|\b(halk muzigi|turk muzigi|turk (sanat|halk|tasavvuf|klasik) muzigi|klasik turk muzigi|fasil|fasli|deyisler\w*|nefesler|sema mukabelesi|mevlevi|musikimizin|sira gecesi|zeybekler)\b/, 'thm'],
  [/\b(metal|metalcore)\b/, 'metal'],
  [/\b(caz|jazz|blues|miles davis)\b/, 'caz'],
  [/\b(vivaldi|mozart|bach|chopin|liszt|haydn|barocco|barok|oda korosu|oda operasi|orchestre|senfonik|aryalar\w*|izdso|bbdso)\b/, 'klasik'],
  [/\brock\b/, 'rock'],
  [/\b(turkce pop|k pop|pop muzik)\b/, 'pop'],
]
export function genreFromTitle(title: string): string | null {
  const f = fold(title)
  return TITLE_GENRES.find(([re]) => re.test(f))?.[1] ?? null
}

/** Rule 4: words in the title. Used to add a sub-category, or to rescue something a seller filed under "other". */
export function fromTitle(title: string): Placed | null {
  const f = fold(title)
  for (const [re, p] of TITLE_RULES) if (re.test(f)) return p
  return null
}
