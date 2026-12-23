// Smaller sellers, kept apart from the big five in connectors.ts. Same contract, same style.
// Biletino is missing on purpose: Cloudflare answers 403 to plain fetch and to a normal headless Chromium alike.
import { load } from 'cheerio'
import type { Connector } from './connectors.ts'
import type { Listing } from './db.ts'
import { fetchJson, fetchText, jsonLd } from './http.ts'
import { cityOf, districtOf, localIso, nowLocal } from './text.ts'

const num = (v: unknown) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
const coord = (v: unknown) => num(v) || null
const future = (rows: Listing[]) => { const now = nowLocal().slice(0, 10); return rows.filter(r => r.startsAt.slice(0, 10) >= now) }
/** Strip tags and decode entities. */
const plain = (html: unknown) => load(`<i>${html ?? ''}</i>`)('i').text().replace(/\s+/g, ' ').trim()

// --- İş Sanat ------------------------------------------------------------------------------

const ISSANAT = 'https://issanat.com.tr'

// The calendar gives a street address, not the hall. The four buildings are far enough apart to tell by it.
const ISSANAT_HALLS: [RegExp, string][] = [
  [/Eminönü/i, 'Türkiye İş Bankası Müzesi'], [/Beyoğlu/i, 'Türkiye İş Bankası Resim Heykel Müzesi'],
  [/Altındağ|Ankara/i, 'İktisadi Bağımsızlık Müzesi'], [/Kuleleri|Levent/i, 'İş Kuleleri Salonu'],
]
const issanatKey = (href?: string) => href?.match(/^(?:https:\/\/(?:www\.)?issanat\.com\.tr)?\/etkinlik\/([\w%-]+)\/?(?:[?#]|$)/)?.[1]

const issanat: Connector = {
  source: 'issanat',
  label: 'İş Sanat',
  async list() {
    // The performing arts page names the hall and the kind of event; the calendar calls every concert "Etkinlik".
    // Some dates of a series are left without a kind there; another date with the same title has it.
    const stage = new Map<string, { hall: string, kind: string }>(), kinds = new Map<string, string>()
    const $list = load(await fetchText(`${ISSANAT}/sahne-sanatlari/etkinlikler/`))
    $list('.isan-list-row').each((_, el) => {
      const key = issanatKey($list(el).find('h3 a').attr('href'))
      const kind = plain($list(el).find('[class*="event_list_category"]').html())
      if (key) stage.set(key, { hall: plain($list(el).find('.event_list_address').html()), kind })
      if (kind) kinds.set(plain($list(el).find('h3 a').html()), kind)
    })
    const rows = new Map<string, Listing>()
    const now = new Date()
    for (let m = 0; m < 8; m++) {
      const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + m, 1)).toISOString().slice(0, 7)
      const $ = load(await fetchText(`${ISSANAT}/etkinlik-takvimi/?isan_month=${month}`))
      $('.isan-info').each((_, el) => {
        const link = $(el).find('.isan-info-title'), key = issanatKey(link.attr('href')), title = plain(link.html())
        // "27 Aralık 2026 11:30 – 12:15", or two full dates for a programme that runs for weeks, listed on its first day.
        const when = $(el).find('small').first().text().toLocaleLowerCase('tr').match(/(\d{1,2}) (\S+) (\d{4}) (\d{1,2}):(\d{2})/)
        if (!key || !title || !when || !TR_MONTHS.includes(when[2]!)) return
        const startsAt = `${when[3]}-${pad(TR_MONTHS.indexOf(when[2]!) + 1)}-${pad(when[1]!)}T${pad(when[4]!)}:${when[5]}`
        const address = plain($(el).find('p').first().html()), known = stage.get(key)
        const city = cityOf(address) ?? 'İstanbul'
        const sourceId = `${key}|${startsAt}`
        rows.set(sourceId, {
          source: 'issanat', sourceId, eventKey: key, url: `${ISSANAT}/etkinlik/${key}/`, title, startsAt,
          venue: known?.hall || ISSANAT_HALLS.find(([re]) => re.test(address))?.[1] || address,
          // Districts are İstanbul's; Ankara's Ulus is also the name of a neighbourhood in Beşiktaş.
          city, district: city === 'İstanbul' ? districtOf(address) : null,
          srcCat: known?.kind || kinds.get(title) || plain($(el).find('.isan-badge').html()) || null,
          // Without the "-300x203" of the thumbnail this is the full picture.
          image: $(el).find('img').attr('src')?.replace(/-\d+x\d+(?=\.\w+$)/, '') ?? null,
        })
      })
    }
    return { rows: future([...rows.values()]), detailed: true }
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
  async detail(eventKey, stub, known = []) {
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
    // The page lists only the first ten dates, often all past for a workshop that runs every day; the search call has them all.
    const starts = new Set<string>([...(a.eventDates ?? []).filter((d: any) => d.eventStartDate).map((d: any) => localIso(d.eventStartDate)), ...known.map(k => k.startsAt)])
    // One ticket list serves every date, so with several dates the price is the series', not a session's.
    return future([...starts].map(startsAt => ({ ...base, seriesPrice: starts.size > 1, sourceId: `${eventKey}:${startsAt}`, startsAt }) satisfies Listing))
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
    // The calendar fills itself month by month from a JSON endpoint, nine events a page, each with its start time and address.
    const rows = new Map<string, Listing>()
    const now = new Date()
    for (let m = 0; m < 13; m++) {
      const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + m, 1)).toISOString().slice(0, 7)
      for (let page = 1; page <= 200; page++) {
        const j = await fetchJson(`${BILETIMGO}/etk-tkvm-post-rsc`, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', 'x-requested-with': 'XMLHttpRequest', 'accept': 'application/json' },
          body: new URLSearchParams({ takvimlistele: '1', ay: month, sayfa: String(page) }),
        })
        if (j.success !== true) throw new Error(`biletimgo calendar: ${j.message ?? 'no success flag'}`)
        for (const e of j.events ?? []) {
          const id = String(e.id ?? ''), title = plain(e.baslik), slug = String(e.seourl ?? '')
          if (!id || !title || !e.baslangic_stamp) continue
          const venue = plain(e.mekan), address = plain(e.adres)
          rows.set(`${id}|${e.tarih_id ?? 0}`, {
            source: 'biletimgo', sourceId: e.tarih_id ? `${id}:${e.tarih_id}` : id, eventKey: id,
            url: `${BILETIMGO}/${e.tip === 'takvimli' ? 'takvimli-etkinlik' : 'etkinlik'}/${slug}-${id}`,
            title, startsAt: localIso(Number(e.baslangic_stamp) * 1000), venue, city: cityOf(address) ?? cityOf(venue),
            srcCat: plain(e.kategori_adi) || null, district: districtOf(address.split(' - ').at(-1)), address,
            image: e.resim ? new URL(String(e.resim), `${BILETIMGO}/`).href : null,
          })
        }
        if (!j.has_more) break
      }
    }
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
    // A workshop's page keeps showing its first date after it has passed; the calendar has the date this listing is for.
    const when = stub && !stub.startsAt.endsWith('T00:00') && stub.startsAt.slice(0, 10) >= nowLocal().slice(0, 10) ? stub.startsAt : startsAt
    const pin = $('.fa-map-marker-alt').closest('.bilgikutu').find('.yaziboyut')
    const address = pin.clone().children().remove().end().text().replace(/\s+/g, ' ').trim()
    const boxes = $('.biletkutu')
    const prices = boxes.find('.biletfiyatg').map((_, p) => lira($(p).text())).get().filter(p => p > 0)
    const canonical = $('link[rel="canonical"]').attr('href')
    return future([{
      source: 'biletimgo', sourceId: eventKey, eventKey, url: canonical?.includes(`-${eventKey}`) ? canonical : stub?.url ?? `${BILETIMGO}/etkinlik/e-${eventKey}`,
      title, startsAt: when,
      venue: plain(ev?.location?.name) || pin.find('.etkilikbilgibaslik').text().replace(/\s+/g, ' ').trim() || stub?.venue || '',
      city: cityOf(ev?.location?.address?.addressLocality) ?? cityOf(address) ?? stub?.city ?? null,
      priceMin: prices.length ? Math.min(...prices) : null, priceMax: prices.length ? Math.max(...prices) : null,
      // Sold out only when ticket types are shown and none of them can be bought.
      soldOut: boxes.length > 0 && boxes.find('a.satinalbuton').length === 0,
      srcCat: field('Kategori') || stub?.srcCat || null,
      district: districtOf(address) ?? stub?.district ?? null, address,
      image: [ev?.image].flat()[0] ?? $('meta[property="og:image"]').attr('content') ?? stub?.image ?? null,
    }])
  },
}

export const EXTRA_CONNECTORS: Connector[] = [issanat, mobilet, biletimgo]
