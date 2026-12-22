// Saves one small real response per seller under test/fixtures, for the connector tests.
// Run again (node scripts/fixtures.mjs) when a seller changes its format and a test needs new samples.
import { mkdirSync, writeFileSync } from 'node:fs'
import { load } from 'cheerio'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36'
const get = async (url, init = {}) => (await fetch(url, { ...init, headers: { 'user-agent': UA, 'accept-language': 'tr-TR', ...init.headers } })).text()
const save = (path, body) => {
  const file = `test/fixtures/${path}`
  mkdirSync(file.split('/').slice(0, -1).join('/'), { recursive: true })
  writeFileSync(file, typeof body === 'string' ? body : JSON.stringify(body, null, 1))
  console.log('saved', file)
}

// Biletix: three search documents, and the sessions and detail of the first event.
const today = new Date().toISOString().slice(0, 10)
const solr = JSON.parse(await get('https://www.biletix.com/solr/tr/select', {
  method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ wt: 'json', q: '*:*', sort: 'start asc', start: '40', rows: '3', fq: `start:[${today}T00:00:00Z TO 2029-12-31T23:59:59Z] AND type:event AND category:MUSIC` }),
}))
solr.response.numFound = solr.response.docs.length
save('biletix/solr.json', solr)
const BILETIX = 'https://www.biletix.com/wbtxapi/api/v1/bxcached/event'
for (const [name, call] of [['performances', 'getPerformanceList'], ['detail', 'getEventDetail']])
  save(`biletix/${name}.json`, JSON.parse(await get(`${BILETIX}/${call}/${solr.response.docs[0].id}/INTERNET/tr`)))

// Passo: genres, three events, one detail.
const passoHeaders = { 'accept': 'application/json', 'content-type': 'application/json', 'currentculture': 'tr-TR', 'referer': 'https://www.passo.com.tr/' }
const PASSO = 'https://ticketingweb.passo.com.tr/api/passoweb'
save('passo/genres.json', JSON.parse(await get(`${PASSO}/getallgenres/118`, { headers: passoHeaders })))
const passo = JSON.parse(await get(`${PASSO}/allevents`, { method: 'POST', headers: passoHeaders, body: JSON.stringify({ LanguageId: 118, from: 0, size: 3 }) }))
passo.totalItemCount = passo.valueList.length
save('passo/allevents.json', passo)
for (const e of passo.valueList) {
  const body = await get(`${PASSO}/geteventdetails/${e.seoUrl}/${e.id}/118`, { headers: { accept: 'application/json', currentculture: 'tr-TR', referer: 'https://www.passo.com.tr/' } })
  if (!body.trim().startsWith('{')) continue
  // Keep the listing in step with the detail we managed to save.
  passo.valueList = [e, ...passo.valueList.filter(x => x !== e)]
  save('passo/allevents.json', passo)
  save('passo/detail.json', JSON.parse(body))
  break
}

// Bugece: three events.
const bugece = JSON.parse(await get('https://bugece.co/api/list?pageSize=3&page=1'))
bugece.data.totalHits = bugece.data.hits.length
save('bugece/list.json', bugece)

// Biletinial: three listing items and the page of the first.
const qs = new URLSearchParams({ region: 'tr-tr', cityId: '0', cityUrl: '', order: '0', isKids: 'false', isCampaign: 'false', isForeign: 'false', organizerUrl: 'muzik', page: '0' })
const biletinial = JSON.parse(await get(`https://biletinial.com/List/GetMoreItems?${qs}`, { headers: { 'x-requested-with': 'XMLHttpRequest', 'accept': 'application/json' } }))
biletinial.items = biletinial.items.slice(0, 3)
save('biletinial/list.json', biletinial)
save('biletinial/event.html', await get(`https://biletinial.com/tr-tr/muzik/${biletinial.items[0].seoUrl}`))

// BiletimGO: one page of the calendar endpoint, cut to three events.
const biletimgo = JSON.parse(await get('https://www.biletimgo.com/etk-tkvm-post-rsc', {
  method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', 'x-requested-with': 'XMLHttpRequest' },
  body: new URLSearchParams({ takvimlistele: '1', ay: today.slice(0, 7), sayfa: '1' }),
}))
Object.assign(biletimgo, { events: biletimgo.events.slice(0, 3), total: 3, total_pages: 1, next_page: null, has_more: false })
save('biletimgo/calendar.json', biletimgo)

// Bubilet: a trimmed sitemap and one event page.
const sitemap = await get('https://www.bubilet.com.tr/sitemap.xml')
const urls = [...sitemap.matchAll(/<loc>([^<]+\/etkinlik\/[^<]+)<\/loc>/g)].map(m => m[1])
const picked = urls.slice(100, 103)
save('bubilet/sitemap.xml', `<urlset>${picked.map(u => `<url><loc>${u}</loc></url>`).join('')}<url><loc>https://www.bubilet.com.tr/istanbul</loc></url></urlset>`)
save('bubilet/event.html', await get(picked[0]))

// İş Sanat: next month's calendar entries, and the concerts on the performing arts page.
const cut = (html, selector, n) => { const $ = load(html); return $(selector).slice(0, n).map((_, el) => $.html(el)).get().join('\n') }
const nextMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1)).toISOString().slice(0, 7)
save('issanat/calendar.html', cut(await get(`https://issanat.com.tr/etkinlik-takvimi/?isan_month=${nextMonth}`), '.isan-info', 60))
save('issanat/stage.html', cut(await get('https://issanat.com.tr/sahne-sanatlari/etkinlikler/'), '.isan-list-row', 8))
