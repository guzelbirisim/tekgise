// Fills in concert genres that no seller supplied, from MusicBrainz (open data, one request a second).
import { db } from './db.ts'
import { sleep } from './http.ts'
import { settled } from './rebuild.ts'
import { fold } from './text.ts'

// MusicBrainz tags → our sub-categories. First match wins, so the specific ones come first.
const TAG_RULES: [RegExp, string][] = [
  [/arabes(k|que)/, 'arabesk'],
  [/turkish (folk|classical|art)|turk (halk|sanat)|anatolian folk|\bfolk\b|turku/, 'thm'],
  [/metal/, 'metal'],
  [/hip hop|rap\b|trap/, 'rap'],
  [/jazz|blues|soul|funk/, 'caz'],
  [/classical|opera|orchestra|baroque/, 'klasik'],
  [/electro|house|techno|trance|edm|dance/, 'elektronik'],
  [/indie|alternative|shoegaze|post punk|post rock/, 'alternatif'],
  [/rock|punk/, 'rock'],
  [/pop/, 'pop'],
  [/world|ethnic|flamenco|latin|balkan/, 'dunya'],
]

/** Well-known acts that MusicBrainz has no usable genre for. Used last, after what sellers say and what was looked up. */
export const KNOWN_GENRES = new Map(Object.entries({
  rap: 'sagopa-kajmer sehinsah taladro sancak kayra lvbel-c5 eypio cakal',
  pop: 'tugkan feride-hilal-akin murat-boz melek-mosso buray ferhat-gocer erol-evgin goksel zeynep-bastik irem-derici hadise gulsen funda-arar burak-kut cem-belevi reyhan-karaca grup-gundogarken',
  rock: 'model pera kurtalan-ekspres umut-kaya direc-t',
  metal: 'tarja-turunen',
  alternatif: 'can-kazaz ikiye-on-kala',
  thm: 'coskun-sabah cevdet-bagca tolga-sag erdal-erzincan tolga-candar incesaz oguz-aksac zara emel-sayin',
  arabesk: 'emrah',
  klasik: 'hakan-aysev',
  caz: 'ferit-odman',
  dunya: 'kolektif-istanbul ayhan-sicimoglu',
}).flatMap(([sub, slugs]) => slugs.split(' ').map(slug => [slug, sub] as const)))

function genreOf(tags: { name: string, count: number }[]): string | null {
  for (const tag of [...tags].sort((a, b) => b.count - a.count)) {
    const name = fold(tag.name)
    for (const [re, sub] of TAG_RULES) if (re.test(name)) return sub
  }
  return null
}

/** Looks up to `max` artists whose concerts have no genre. Each artist is asked about once, found or not. */
export async function lookUpGenres(max: number) {
  const d = db()
  const artists = d.prepare(`select a.slug, a.name from artists a
    where a.slug not in (select slug from artist_genres)
      and exists (select 1 from event_artists ea join events e on e.id = ea.event_id where ea.slug = a.slug and e.cat = 'konser' and e.sub is null)
    order by a.events desc limit ?`).all(max) as { slug: string, name: string }[]
  let found = 0
  for (const a of artists) {
    let sub: string | null = null
    try {
      const url = `https://musicbrainz.org/ws/2/artist?fmt=json&limit=5&query=${encodeURIComponent(`artist:"${a.name.replace(/"/g, '')}"`)}`
      const res = await fetch(url, { headers: { 'user-agent': 'tekgise/0.1 (personal event search)', 'accept': 'application/json' }, signal: AbortSignal.timeout(20000) })
      if (res.status === 503 || res.status === 429) { await sleep(5000); continue }
      const hits: any[] = res.ok ? (await res.json()).artists ?? [] : []
      // Only an exact name match counts; prefer one MusicBrainz places in Turkey.
      const same = hits.filter(h => fold(h.name) === fold(a.name) && (h.score ?? 0) >= 90)
      const hit = same.find(h => h.country === 'TR' || h.area?.name === 'Türkiye' || h.area?.name === 'Turkey') ?? (same.length === 1 ? same[0] : undefined)
      if (hit?.tags?.length) sub = genreOf(hit.tags)
    }
    catch { /* a failed lookup is retried on a later run */ continue }
    await settled()
    d.prepare('insert or replace into artist_genres (slug, sub, source, at) values (?, ?, ?, ?)').run(a.slug, sub, 'musicbrainz', new Date().toISOString())
    if (sub) found++
    await sleep(1100)
  }
  return { asked: artists.length, found }
}
