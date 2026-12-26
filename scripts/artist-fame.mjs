// Writes core/artist-fame.json: how often each artist's Turkish Wikipedia page was read in a month. Run by hand, now and
// then; the site only reads the file, as a starting order until its own visitors have shown what they look for (core/interest.ts).
//   node scripts/artist-fame.mjs <where to keep progress>.json https://site.example/api/artists [more lists]
// Stopped halfway, it goes on from the progress file.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fold } from '../core/text.ts'

const OUT = new URL('../core/artist-fame.json', import.meta.url)
const HEADERS = { 'user-agent': 'tekgise-bot/1.0 (+https://tekgise.guzelbirisim.com; tekgise@bdinc.dev)' }
const [progress, ...lists] = process.argv.slice(2)
const done = existsSync(progress) ? JSON.parse(readFileSync(progress, 'utf8')) : { asked: {}, reads: {} }
const save = () => writeFileSync(progress, JSON.stringify(done))
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function get(url) {
  for (let tries = 0; tries < 40; tries++) {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30000) })
    if (res.status === 404) return null
    if (res.ok) return res.json()
    if (res.status !== 429 && res.status < 500) throw new Error(`${res.status} ${url}`)
    console.log(new Date().toISOString().slice(11, 19), res.status, 'wait', res.headers.get('retry-after'))
    await sleep(1000 * Math.min(90, (Number(res.headers.get('retry-after')) || 10) + 1))
  }
  throw new Error(`no answer: ${url}`)
}

const artists = new Map()
for (const from of lists) for (const a of from.startsWith('http') ? await get(from) : JSON.parse(readFileSync(from, 'utf8'))) artists.set(a.slug, a.name)

// "Duman" is smoke and "Zakkum" a plant: a page counts only when its short description is of someone on a stage.
const ACT = /sarkici|muzi[ks]|muzisyen|grubu|grup\b|ikili|topluluk|oyuncu|aktor|aktris|komedyen|stand ?up|rapci|besteci|soz yazari|piyanist|kemanci|gitarist|orkestra|\bdj\b|yapimci|sanatci|solist|soprano|tenor|bariton|sunucu|tiyatro|yazar|ozan|halk asigi|fenomen|radyo|illuzyon|dansci|singer|band\b|musician|actor|actress|comedian|rapper/
const NOT_ACT = /roman|album|sarkisi|filmi|\bfilm\b|dizisi|oyunu\b|ilce|\bkoy|\bmuze|anlam ayrimi|futbolcu|kitab/
const titleCase = s => (s === s.toLocaleUpperCase('tr') ? s.toLocaleLowerCase('tr').replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('tr')) : s)
const clean = s => s.replace(/[|#<>[\]{}]/g, ' ').replace(/\s+/g, ' ').trim()

/** Wikipedia page per slug, asked for fifty titles at a time. */
async function pagesOf(wanted) {
  const found = new Map()
  for (const { slug, title } of wanted) if (done.asked[title] && !found.has(slug)) found.set(slug, done.asked[title])
  wanted = wanted.filter(w => done.asked[w.title] === undefined)
  for (let i = 0; i < wanted.length; i += 50) {
    const batch = wanted.slice(i, i + 50)
    const j = await get(`https://tr.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', maxlag: '5', prop: 'description', titles: [...new Set(batch.map(w => w.title))].join('|') })}`)
    const to = new Map([...(j.query?.normalized ?? []), ...(j.query?.redirects ?? [])].map(r => [r.from, r.to]))
    const pages = new Map((j.query?.pages ?? []).filter(p => !p.missing && !p.invalid).map(p => [p.title, p]))
    for (const { slug, title } of batch) {
      let name = title
      for (let n = 0; n < 3 && to.has(name); n++) name = to.get(name)
      const page = pages.get(name), about = fold(page?.description ?? '')
      done.asked[title] = page && ACT.test(about) && !NOT_ACT.test(about) ? page.title : ''
      if (done.asked[title] && !found.has(slug)) found.set(slug, page.title)
    }
    save()
    await sleep(1500)
  }
  return found
}

const names = [...artists].map(([slug, name]) => ({ slug, name: clean(name) })).filter(a => a.name && a.name.length <= 60)
const pages = await pagesOf(names.flatMap(a => [...new Set([a.name, titleCase(a.name)])].map(title => ({ slug: a.slug, title }))))
console.log('by name', pages.size, 'of', names.length)
// Acts named after something else have the kind of act in the title: "Duman (müzik grubu)".
const SUFFIXES = ['grup', 'müzik grubu', 'şarkıcı', 'müzisyen', 'oyuncu', 'rapçi']
for (const [slug, page] of await pagesOf(names.filter(a => !pages.has(a.slug) && a.name.split(' ').length <= 2).flatMap(a => SUFFIXES.map(s => ({ slug: a.slug, title: `${titleCase(a.name)} (${s})` }))))) pages.set(slug, page)
console.log('with the kind of act', pages.size)

// The last three whole months, people only.
const month = n => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)).toISOString().slice(0, 10).replaceAll('-', '') }
// Looked over by hand: a genre, a party night, and a band that is probably another one.
const WRONG = new Set(['crush', 'rock-roll', 'walkman'])
const fame = {}, { reads } = done
for (const [slug, page] of pages) {
  if (reads[page] === undefined) {
    const j = await get(`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/tr.wikipedia/all-access/user/${encodeURIComponent(page.replaceAll(' ', '_'))}/monthly/${month(-3)}/${month(0)}`)
    reads[page] = Math.round((j?.items ?? []).slice(0, 3).reduce((n, i) => n + i.views, 0) / 3)
    save()
    await sleep(120)
  }
  if (reads[page] > 0 && !WRONG.has(slug)) fame[slug] = reads[page]
}
writeFileSync(OUT, `${JSON.stringify(Object.fromEntries(Object.entries(fame).sort((a, b) => a[0].localeCompare(b[0], 'en'))), null, 1)}\n`)
console.log('written', Object.keys(fame).length)
console.log(Object.entries(fame).sort((a, b) => b[1] - a[1]).slice(0, 45).map(([s, n]) => `${s} (${pages.get(s)}) ${n}`).join('\n'))
