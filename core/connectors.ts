// One connector per seller. Each turns the seller's own format into Listing rows.
import type { Listing } from './db.ts'
import { fetchJson, fetchText, jsonLd, sitemapUrls } from './http.ts'
import { cityOf, districtOf, localIso, nowLocal, plainText } from './text.ts'

export interface Connector {
  source: string
  label: string
  /** The host of a seller that limits requests: its details are fetched a few at a time all day (trickle.ts). */
  trickle?: string
  /** Cheap pass over the whole catalogue: rows, or only event keys when the seller has no listing data. */
  list(): Promise<{ rows?: Listing[], keys?: string[], detailed?: boolean }>
  /**
   * Expensive pass for one event: every session with price and coordinates. `known` holds the event's current rows,
   * for sellers whose event page shows fewer dates than their catalogue.
   */
  detail?(eventKey: string, stub: Listing | null, known?: Listing[]): Promise<Listing[]>
}

const num = (v: unknown) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
const future = (rows: Listing[]) => { const now = nowLocal().slice(0, 10); return rows.filter(r => r.startsAt.slice(0, 10) >= now) }

// --- Biletix -------------------------------------------------------------------------------

const BILETIX_IMG = 'https://www.biletix.com/static/images/live/event/eventimages/'
const BILETIX_API = 'https://www.biletix.com/wbtxapi/api/v1/bxcached/event'
// Sessions nobody can buy: sales closed, cancelled, over. The API's `active` flag is false even for sessions on sale.
const BILETIX_GONE = ['s00_closed', 's04_cancelled', 's13_old_over']

async function biletixApi(call: string, eventKey: string) {
  const j = await fetchJson(`${BILETIX_API}/${call}/${eventKey}/INTERNET/tr`, { headers: { accept: 'application/json' } })
  if (j.status !== 'SUCCESS') throw new Error(`biletix ${call} ${eventKey}: ${j.status ?? 'no status'}`)
  return j.data
}

const biletix: Connector = {
  source: 'biletix',
  label: 'Biletix',
  async list() {
    const rows: Listing[] = []
    const today = new Date().toISOString().slice(0, 10)
    for (let start = 0; ; start += 2000) {
      const body = new URLSearchParams({
        wt: 'json', q: '*:*', sort: 'start asc', start: String(start), rows: '2000',
        fl: 'id,type,name,venue,city,start,status,artist,subcategory,category,image_url,description',
        fq: `start:[${today}T00:00:00Z TO 2029-12-31T23:59:59Z]`,
      })
      const j = await fetchJson('https://www.biletix.com/solr/tr/select', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body })
      for (const d of j.response.docs) {
        if (d.type !== 'event' || !d.name?.[0] || d.status === 's04_cancelled') continue
        rows.push({
          source: 'biletix', sourceId: d.id, eventKey: d.id,
          url: `https://www.biletix.com/etkinlik/${d.id}/TURKIYE/tr`,
          title: d.name[0], startsAt: localIso(d.start), venue: d.venue?.[0] ?? '', city: cityOf(d.city?.[0]),
          soldOut: d.status === 's02_soldout', srcCat: d.subcategory ?? d.category ?? null,
          performers: (d.artist ?? []).filter(Boolean), image: d.image_url ? BILETIX_IMG + d.image_url : null,
          description: plainText(d.description?.[0]),
        })
      }
      if (start + 2000 >= j.response.numFound) break
    }
    return { rows }
  },
  async detail(eventKey, stub) {
    if (!stub) return []
    // The event page fetches these in the browser; since December 2026 its HTML rarely carries them.
    const perfs: any[] = await biletixApi('getPerformanceList', eventKey) ?? []
    if (!perfs.length) return []
    const info = await biletixApi('getEventDetail', eventKey)
    if (!info) return []
    return future(perfs.filter(p => !BILETIX_GONE.includes(p.status)).map(p => ({
      ...stub,
      sourceId: `${eventKey}:${p.performanceCode}`,
      title: info.eventName ?? stub.title,
      startsAt: localIso(p.performanceDate),
      venue: p.venueName ?? info.venueName ?? stub.venue,
      city: cityOf(p.venueCity ?? info.venueCity) ?? stub.city,
      lat: num(info.venueLatitude), lon: num(info.venueLongitude),
      priceMin: p.minPrice ? p.minPrice / 100 : null,
      soldOut: p.status === 's02_soldout',
      district: districtOf(info.venueTown),
      description: stub.description ?? plainText(info.eventDescription),
    })))
  },
}

// --- Passo ---------------------------------------------------------------------------------

const PASSO_API = 'https://ticketingweb.passo.com.tr/api/passoweb'
const PASSO_HEADERS = { 'accept': 'application/json', 'content-type': 'application/json', 'currentculture': 'tr-TR', 'referer': 'https://www.passo.com.tr/' }
const passoImage = (name?: string | null) => (name ? `https://image.passo.com.tr/api/r/tr/p/event/${name.split('?')[0]}?w=760&h=400` : null)

function passoArtist(raw?: string | null): string[] {
  try {
    const tr = JSON.parse(raw ?? '{}').tr as string | undefined
    const name = tr?.replace(/\s*(konser|maç|tiyatro)?\s*biletleri\s*$/i, '').trim()
    return name ? [name] : []
  }
  catch { return [] }
}

const passo: Connector = {
  source: 'passo',
  label: 'Passo',
  async list() {
    const genres = new Map<number, string>()
    for (const g of (await fetchJson(`${PASSO_API}/getallgenres/118`, { headers: PASSO_HEADERS })).valueList ?? []) genres.set(g.id, g.name)
    const rows: Listing[] = []
    for (let from = 0; ; from += 500) {
      const j = await fetchJson(`${PASSO_API}/allevents`, { method: 'POST', headers: PASSO_HEADERS, body: JSON.stringify({ LanguageId: 118, from, size: 500 }) })
      for (const e of j.valueList ?? []) {
        if (e.cancelled) continue
        rows.push({
          source: 'passo', sourceId: String(e.id), eventKey: `${e.seoUrl}/${e.id}`,
          url: `https://www.passo.com.tr/tr/etkinlik/${e.seoUrl}/${e.id}`,
          title: e.name.trim(), startsAt: e.date.slice(0, 16), venue: e.venueName ?? '',
          city: cityOf(e.venueSeoTitle?.replace(/-\s*Passo\s*$/i, '')) ?? cityOf(e.venueSeoUrl?.replace(/-/g, ' ')) ?? cityOf(e.name),
          srcCat: genres.get(e.genreId) ?? null, performers: passoArtist(e.artistName), image: passoImage(e.homePageImagePath),
        })
      }
      if (from + 500 >= (j.totalItemCount ?? 0)) break
    }
    return { rows: future(rows) }
  },
  async detail(eventKey, stub) {
    if (!stub) return []
    const d = (await fetchJson(`${PASSO_API}/geteventdetails/${eventKey}/118`, { headers: PASSO_HEADERS })).value
    if (!d?.id) return []
    const prices = (d.categories ?? []).map((c: any) => c.price).filter((p: number) => p > 0)
    return [{
      ...stub,
      startsAt: d.date?.slice(0, 16) ?? stub.startsAt,
      venue: d.venueName ?? stub.venue,
      city: cityOf(d.venueCity) ?? cityOf(d.venueAdress) ?? stub.city,
      lat: num(d.venueLatitude), lon: num(d.venueLongitude),
      priceMin: prices.length ? Math.min(...prices) : num(d.lowPrice) || null,
      priceMax: prices.length ? Math.max(...prices) : num(d.highPrice) || null,
      soldOut: d.isAvailable === false && d.futureEvent !== true,
      srcCat: [d.genreName, d.subGenreName].filter(Boolean).join(' ') || stub.srcCat,
      image: passoImage(d.homePageImageName) ?? stub.image,
      district: districtOf(d.venueCounty, d.venueAdress),
      description: plainText(d.detailPageDescription),
    }]
  },
}

// --- Bugece --------------------------------------------------------------------------------

const bugece: Connector = {
  source: 'bugece',
  label: 'Bugece',
  async list() {
    const rows: Listing[] = []
    for (let page = 1; ; page++) {
      const d = (await fetchJson(`https://bugece.co/api/list?pageSize=100&page=${page}`)).data
      for (const e of d.hits ?? []) {
        rows.push({
          source: 'bugece', sourceId: e.slug, eventKey: e.slug, url: `https://bugece.co/event/${e.slug}`,
          title: e.name, startsAt: localIso(e.start_time ?? e.date), venue: e.venue?.name ?? '', city: cityOf(e.city?.name),
          lat: num(e._geo?.lat), lon: num(e._geo?.lng), priceMin: e.show_price === false ? null : num(e.starting_from),
          srcCat: (e.music_categories ?? []).map((c: any) => c.name).join(' ') || 'club', image: e.image ?? null,
          soldOut: (e.badges ?? []).some((b: any) => /bekleme listesi|sold ?out|tükendi/i.test(b.name ?? '')),
        })
      }
      if (page * 100 >= (d.totalHits ?? 0) || !d.hits?.length) break
    }
    return { rows: future(rows), detailed: true }
  },
}

// --- Biletinial ----------------------------------------------------------------------------

const BILETINIAL_CATS = ['muzik', 'tiyatro', 'opera-bale', 'etkinlik', 'egitim', 'spor']
// Event groups are curated lists; 311 is stand-up, which has no category of its own.
const BILETINIAL_GROUPS: [number, string][] = [[311, 'stand-up']]
const BILETINIAL_IMG = 'https://b6s54eznn8xq.merlincdn.net'

const biletinial: Connector = {
  source: 'biletinial',
  label: 'Biletinial',
  async list() {
    const rows = new Map<string, Listing>()
    for (const cat of BILETINIAL_CATS) {
      for (let page = 0; page < 60; page++) {
        // cityId 0 means every city; leaving it empty silently returns only the first page.
        const qs = new URLSearchParams({ region: 'tr-tr', cityId: '0', cityUrl: '', order: '0', isKids: 'false', isCampaign: 'false', isForeign: 'false', organizerUrl: cat, page: String(page) })
        const j = await fetchJson(`https://biletinial.com/List/GetMoreItems?${qs}`, { headers: { 'x-requested-with': 'XMLHttpRequest', 'accept': 'application/json' } })
        if (!j.items?.length) break
        for (const e of j.items) {
          for (const s of e.seances ?? []) {
            const sourceId = `${e.id}|${e.saloonName}|${s}`
            rows.set(sourceId, {
              source: 'biletinial', sourceId, eventKey: `${e.organizerUrl ?? cat}/${e.seoUrl}`,
              url: `https://biletinial.com/tr-tr/${e.organizerUrl ?? cat}/${e.seoUrl}`,
              title: e.name.trim(), startsAt: s.slice(0, 16), venue: e.saloonName ?? '', city: cityOf(e.cityName),
              srcCat: cat, image: e.imageUrl ? BILETINIAL_IMG + e.imageUrl : null,
            })
          }
        }
      }
    }
    for (const [group, label] of BILETINIAL_GROUPS) {
      for (let page = 1; page < 30; page++) {
        const j = await fetchJson(`https://biletinial.com/List/GetMoreItems?eventGroupId=${group}&region=tr-tr&page=${page}&pageSize=100`, { headers: { 'x-requested-with': 'XMLHttpRequest', 'accept': 'application/json' } })
        if (!j.items?.length) break
        for (const e of j.items) {
          const path = `${e.organizerUrl ?? 'tiyatro'}/${e.seoUrl}`
          for (const s of e.seances ?? []) {
            const sourceId = `${e.id}|${e.saloonName}|${s}`
            // The same show may already be listed under theatre; the stand-up label is the more specific one.
            rows.set(sourceId, {
              source: 'biletinial', sourceId, eventKey: path, url: `https://biletinial.com/tr-tr/${path}`,
              title: e.name.trim(), startsAt: s.slice(0, 16), venue: e.saloonName ?? '', city: cityOf(e.cityName),
              // The catalogue gives one lowest price for all of the show's dates.
              priceMin: num(e.minTicketAmount) || null, seriesPrice: true, srcCat: label, image: e.imageUrl ? BILETINIAL_IMG + e.imageUrl : null,
            })
          }
        }
        if (j.hasMore === false) break
      }
    }
    return { rows: future([...rows.values()]) }
  },
  async detail(eventKey, stub) {
    if (!stub) return []
    // Each seance is one schema.org Event in the page's JSON-LD (the page used to carry them as microdata).
    const sessions = jsonLd(await fetchText(stub.url)).filter(x => x['@type'] === 'Event' && x.startDate)
    return future(sessions.map((e, i): Listing => {
      const place = e.location ?? {}
      const offer = [e.offers].flat()[0] ?? {}
      const startsAt = localIso(e.startDate)
      const venue = String(place.name ?? stub.venue).replace(/[./\s]+$/, '').trim()
      return {
        ...stub,
        sourceId: `${eventKey}|${venue}|${startsAt}|${i}`,
        title: String(e.name ?? '').trim() || stub.title,
        startsAt, venue,
        city: cityOf(place.address?.addressLocality) ?? cityOf(place.address?.streetAddress) ?? stub.city,
        lat: num(place.geo?.latitude), lon: num(place.geo?.longitude),
        priceMin: num(offer.price ?? offer.lowPrice) || null, priceMax: num(offer.highPrice) || null, seriesPrice: false,
        soldOut: /SoldOut|OutOfStock/i.test(offer.availability ?? ''),
        district: districtOf(place.address?.streetAddress),
        description: plainText(e.description) ?? stub.description,
        performers: [e.performer].flat().filter(Boolean).map((p: any) => String(p.name ?? p).trim()).filter(Boolean).slice(0, 6),
        image: [e.image].flat()[0] ?? stub.image,
      }
    }))
  },
}

// --- Bubilet -------------------------------------------------------------------------------

const BUBILET = 'https://www.bubilet.com.tr'

const bubilet: Connector = {
  source: 'bubilet',
  label: 'Bubilet',
  trickle: 'www.bubilet.com.tr',
  async list() {
    const urls = sitemapUrls(await fetchText(`${BUBILET}/sitemap.xml`))
    return { keys: urls.filter(u => /\/etkinlik\//.test(u)).map(u => new URL(u).pathname) }
  },
  async detail(eventKey) {
    const url = BUBILET + eventKey
    const ld = jsonLd(await fetchText(url))
    const ev = ld.find(x => x['@type'] === 'Event')
    if (!ev?.name) return []
    const crumb = ld.filter(x => x['@type'] === 'BreadcrumbList').map(x => x.itemListElement?.[1]?.name ?? x.itemListElement?.[1]?.item?.name).find((n?: string) => n && n !== 'Trendler')
    const sessions: any[] = ev.subEvent?.length ? ev.subEvent : [ev]
    return future(sessions.filter(s => s.startDate).map((s, i) => {
      const place = s.location ?? ev.location ?? {}
      const offer = s.offers ?? ev.offers ?? {}
      // A session without its own price falls back to the event's lowest, which may belong to another date.
      const ownPrice = sessions.length === 1 || (s.offers?.price ?? s.offers?.lowPrice) != null
      const sessionId = String(offer.url ?? '').match(/\/seans\/(\d+)/)?.[1]
      return {
        source: 'bubilet', sourceId: sessionId ?? `${eventKey}#${i}`, eventKey,
        url: offer.url?.startsWith('http') ? offer.url : url,
        title: ev.name.trim(), startsAt: localIso(s.startDate), venue: (place.name ?? '').trim(),
        city: cityOf(place.address?.addressLocality) ?? cityOf(eventKey.split('/')[1]?.replace(/-/g, ' ')),
        lat: num(place.geo?.latitude), lon: num(place.geo?.longitude),
        priceMin: num(offer.price ?? offer.lowPrice ?? ev.offers?.lowPrice), priceMax: num(offer.highPrice ?? ev.offers?.highPrice), seriesPrice: !ownPrice,
        soldOut: /SoldOut|OutOfStock/i.test(offer.availability ?? ''),
        srcCat: crumb ?? null,
        performers: [ev.performer].flat().filter(Boolean).map((p: any) => p.name).filter(Boolean),
        image: [ev.image].flat()[0] ?? null,
        district: districtOf(place.address?.streetAddress), description: plainText(ev.description),
      } satisfies Listing
    }))
  },
}

export const CONNECTORS: Connector[] = [biletix, passo, bugece, biletinial, bubilet]
export const SELLERS = Object.fromEntries(CONNECTORS.map(c => [c.source, c.label])) as Record<string, string>
