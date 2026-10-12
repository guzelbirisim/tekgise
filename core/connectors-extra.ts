// Smaller sellers, kept apart from the big five in connectors.ts. Same contract, same style.
// Biletino is missing on purpose: Cloudflare answers 403 to plain fetch and to a normal headless Chromium alike.
import { load } from 'cheerio'
import type { Connector } from './connectors.ts'
import type { Listing } from './db.ts'
import { fetchJson, fetchText, jsonLd } from './http.ts'
import { cityOf, localIso, nowLocal } from './text.ts'

const num = (v: unknown) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
const coord = (v: unknown) => num(v) || null
const future = (rows: Listing[]) => { const now = nowLocal().slice(0, 10); return rows.filter(r => r.startsAt.slice(0, 10) >= now) }
/** Strip tags and decode entities. */
const plain = (html: unknown) => load(`<i>${html ?? ''}</i>`)('i').text().replace(/\s+/g, ' ').trim()

// --- İş Sanat ------------------------------------------------------------------------------

const ISSANAT_API = 'https://issanat.com.tr/wp-json/tribe/events/v1/events'

// The API has no venue object; the hall name sits in the excerpt. Every hall is in İstanbul except the Ankara museum.
const issanatCity = (venue: string) => cityOf(venue) ?? (/İktisadi Bağımsızlık/i.test(venue) ? 'Ankara' : 'İstanbul')

const issanat: Connector = {
  source: 'issanat',
  label: 'İş Sanat',
  async list() {
    const rows: Listing[] = []
    for (let page = 1; page <= 20; page++) {
      const j = await fetchJson(`${ISSANAT_API}?per_page=50&page=${page}`)
      for (const e of j.events ?? []) {
        if (e.status !== 'publish' || !e.title) continue
        const venue = plain(e.venue?.venue) || load(e.excerpt ?? '')('.event_list_address').first().text().replace(/\s+/g, ' ').trim()
        const cost = (e.cost_details?.values ?? []).map(Number).filter((n: number) => n > 0)
        rows.push({
          source: 'issanat', sourceId: String(e.id), eventKey: String(e.id), url: e.url,
          title: plain(e.title), startsAt: e.utc_start_date ? localIso(`${e.utc_start_date.replace(' ', 'T')}Z`) : e.start_date.slice(0, 16).replace(' ', 'T'),
          venue, city: cityOf(e.venue?.city) ?? issanatCity(venue),
          lat: coord(e.venue?.geo_lat), lon: coord(e.venue?.geo_lng),
          priceMin: cost.length ? Math.min(...cost) : null, priceMax: cost.length ? Math.max(...cost) : null,
          srcCat: (e.categories ?? []).map((c: any) => plain(c.name)).filter((n: string) => !/anasayfa/i.test(n)).join(' / ') || null,
          image: e.image?.url ?? null,
        })
      }
      if (page >= (j.total_pages ?? 1) || !j.events?.length) break
    }
    return { rows: future(rows), detailed: true }
  },
}

// --- Mobilet -------------------------------------------------------------------------------

const MOBILET = 'https://mobilet.com'
// The site's own search box posts here; an empty search with a high limit returns every live event in one call.
const MOBILET_SEARCH = 'https://api-v2.mobilet.com/event/searchEvent'
// Sinematek film screenings and the seller's own test entries.
const mobiletSkip = (h: any) => h.eventType?.eventTypeName === 'Sinema' || /^test mobilet/i.test(h.eventName ?? '')
const mobiletUrl = (id: string | number) => `${MOBILET}/tr/event/${id}/`

const mobilet: Connector = {
  source: 'mobilet',
  label: 'Mobilet',
  async list() {
    const j = await fetchJson(MOBILET_SEARCH, { method: 'POST', headers: { 'content-type': 'application/json', 'origin': MOBILET, 'referer': `${MOBILET}/` }, body: JSON.stringify({ search: '', offset: 0, limit: 2000 }) })
    const rows = new Map<string, Listing>()
    // Parents are venue or series pages; their events are in the same result as ordinary hits.
    for (const h of j.data?.hits ?? []) {
      if (h.isParent || !h.eventId || !h.eventName || mobiletSkip(h)) continue
      for (const d of h.eventDates ?? []) {
        if (!d.eventStartDate) continue
        const startsAt = localIso(d.eventStartDate)
        rows.set(`${h.eventId}:${startsAt}`, {
          source: 'mobilet', sourceId: `${h.eventId}:${startsAt}`, eventKey: String(h.eventId), url: mobiletUrl(h.eventId),
          title: h.eventName.trim(), startsAt, venue: h.eventLocation?.locationName?.trim() ?? '',
          city: cityOf(h.eventLocation?.city?.cityName) ?? cityOf(h.eventLocation?.locationName),
          soldOut: h.eventTag === 'OUTOFSTOCK', srcCat: h.eventType?.eventTypeName ?? null, image: h.eventHorizontalImage?.url ?? null,
        })
      }
    }
    return { rows: future([...rows.values()]) }
  },
  async detail(eventKey, stub) {
    const html = await fetchText(mobiletUrl(eventKey))
    const next = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
    if (!next) return []
    const a = JSON.parse(next[1]!).props?.pageProps?.defaultEventDetailData?.data?.events?.data?.[0]?.attributes
    if (!a?.eventName || a.eventTag === 'EXPIRED') return []
    const place = a.eventLocation?.data?.attributes ?? {}
    const tickets: any[] = a.eventTickets ?? []
    const prices = tickets.map(t => num(t.eventProductPrice)).filter((p): p is number => !!p && p > 0)
    const tags: string[] = (a.eventTags ?? []).map((t: any) => t.eventTagName)
    const tagCity = tags.find(t => t.startsWith('LOCATION_'))?.slice(9).replace(/_/g, ' ')
    const base = {
      source: 'mobilet', eventKey, url: mobiletUrl(eventKey),
      title: a.eventName.trim(), venue: place.locationName?.trim() ?? stub?.venue ?? '',
      city: cityOf(place.locationAddress) ?? cityOf(tagCity) ?? stub?.city ?? null,
      lat: coord(place.locationCoordsLat), lon: coord(place.locationCoordsLon),
      priceMin: prices.length ? Math.min(...prices) : null, priceMax: prices.length ? Math.max(...prices) : null,
      soldOut: a.eventTag === 'OUTOFSTOCK' || (tickets.length > 0 && tickets.every(t => t.eventProductTag !== 'AVAILABLE')),
      srcCat: a.eventType?.data?.attributes?.eventTypeName ?? stub?.srcCat ?? null,
      performers: (a.artists?.data ?? []).map((p: any) => p.attributes?.artistName ?? p.attributes?.name).filter(Boolean),
      image: a.eventHorizontalImage?.data?.attributes?.url ?? a.eventVerticalImage?.data?.attributes?.url ?? stub?.image ?? null,
    }
    const starts = new Set<string>((a.eventDates ?? []).filter((d: any) => d.eventStartDate).map((d: any) => localIso(d.eventStartDate)))
    return future([...starts].map(startsAt => ({ ...base, sourceId: `${eventKey}:${startsAt}`, startsAt }) satisfies Listing))
  },
}

// --- BiletimGO -----------------------------------------------------------------------------

const BILETIMGO = 'https://www.biletimgo.com'
const TR_MONTHS = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık']
const pad = (n: number | string) => String(n).padStart(2, '0')
const lira = (s: string) => num(s.replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.'))

const biletimgo: Connector = {
  source: 'biletimgo',
  label: 'BiletimGO',
  async list() {
    // The calendar page carries every upcoming event in one response, grouped into month tabs. It has the day but not the hour.
    const $ = load(await fetchText(`${BILETIMGO}/etkinlik-takvimi`))
    const rows = new Map<string, Listing>()
    $('li.etkkutu').each((_, el) => {
      const card = $(el)
      const href = card.find('a[href*="etkinlik/"]').first().attr('href') ?? ''
      const id = href.match(/-(\d+)\/?$/)?.[1]
      const month = TR_MONTHS.indexOf(card.find('.date .month').text().trim().toLocaleLowerCase('tr')) + 1
      const day = Number(card.find('.date .day').text()), year = Number(card.find('.date .year').text())
      const info = card.find('.info p').first()
      const venue = info.find('span').text().replace(/\s+/g, ' ').trim()
      const title = info.clone().children().remove().end().text().replace(/\s+/g, ' ').trim()
      if (!id || !month || !day || !year || !title) return
      const img = card.find('img').attr('src')
      rows.set(id, {
        source: 'biletimgo', sourceId: id, eventKey: id, url: new URL(href, `${BILETIMGO}/`).href,
        title, startsAt: `${year}-${pad(month)}-${pad(day)}T00:00`, venue, city: cityOf(venue),
        image: img ? new URL(img, `${BILETIMGO}/`).href : null,
      })
    })
    return { rows: future([...rows.values()]) }
  },
  async detail(eventKey, stub) {
    // Any slug works as long as the id is right; the site redirects to the canonical address.
    const html = await fetchText(stub?.url ?? `${BILETIMGO}/etkinlik/e-${eventKey}`)
    const $ = load(html)
    const ev = jsonLd(html).find(x => x['@type'] === 'Event')
    const field = (label: string) => $('.etkilikbilgibaslik').filter((_, s) => $(s).text().trim() === label).parent().clone().children().remove().end().text().replace(/\s+/g, ' ').trim()
    // "Ekim 12, 2026 19:00" when the structured data is missing.
    const text = field('Başlangıç').toLocaleLowerCase('tr').match(/^(\S+) (\d{1,2}), (\d{4}) (\d{1,2}):(\d{2})/)
    const startsAt = /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(ev?.startDate ?? '')
      ? (/[Z+]/.test(ev.startDate.slice(16)) ? localIso(ev.startDate) : ev.startDate.slice(0, 16))
      : text && TR_MONTHS.includes(text[1]!) ? `${text[3]}-${pad(TR_MONTHS.indexOf(text[1]!) + 1)}-${pad(text[2]!)}T${pad(text[4]!)}:${text[5]}` : null
    const title = plain(ev?.name) || stub?.title
    if (!startsAt || !title) return []
    const pin = $('.fa-map-marker-alt').closest('.bilgikutu').find('.yaziboyut')
    const address = pin.clone().children().remove().end().text().replace(/\s+/g, ' ').trim()
    const boxes = $('.biletkutu')
    const prices = boxes.find('.biletfiyatg').map((_, p) => lira($(p).text())).get().filter(p => p > 0)
    const canonical = $('link[rel="canonical"]').attr('href')
    return future([{
      source: 'biletimgo', sourceId: eventKey, eventKey, url: canonical?.includes(`-${eventKey}`) ? canonical : stub?.url ?? `${BILETIMGO}/etkinlik/e-${eventKey}`,
      title, startsAt,
      venue: plain(ev?.location?.name) || pin.find('.etkilikbilgibaslik').text().replace(/\s+/g, ' ').trim() || stub?.venue || '',
      city: cityOf(ev?.location?.address?.addressLocality) ?? cityOf(address) ?? stub?.city ?? null,
      priceMin: prices.length ? Math.min(...prices) : null, priceMax: prices.length ? Math.max(...prices) : null,
      // Sold out only when ticket types are shown and none of them can be bought.
      soldOut: boxes.length > 0 && boxes.find('a.satinalbuton').length === 0,
      srcCat: field('Kategori') || null,
      image: [ev?.image].flat()[0] ?? $('meta[property="og:image"]').attr('content') ?? stub?.image ?? null,
    }])
  },
}

export const EXTRA_CONNECTORS: Connector[] = [issanat, mobilet, biletimgo]
