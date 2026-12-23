// What search engines and link previews are told about an event.

export interface SchemaOffer { source: string, url: string, priceMin: number | null, soldOut: number, suspect: number }
export interface SchemaEvent { title: string, venue: string | null, city: string | null, district: string | null, lat: number | null, lon: number | null, image: string | null }

/** schema.org events, one per date, with every seller's price. The caller passes the dates the page shows. */
export function eventSchema(event: SchemaEvent, sessions: { startsAt: string, offers: SchemaOffer[] }[], url: string, sellerName: (source: string) => string) {
  return sessions.map(s => ({
    '@context': 'https://schema.org',
    '@type': 'Event',
    'name': event.title,
    // Turkey is UTC+3 all year.
    'startDate': `${s.startsAt.slice(0, 16)}:00+03:00`,
    'eventStatus': 'https://schema.org/EventScheduled',
    'eventAttendanceMode': 'https://schema.org/OfflineEventAttendanceMode',
    url,
    ...(event.image ? { image: [event.image] } : {}),
    'location': {
      '@type': 'Place',
      'name': event.venue || event.city || 'Türkiye',
      'address': { '@type': 'PostalAddress', 'addressLocality': event.district ?? event.city ?? undefined, 'addressRegion': event.city ?? undefined, 'addressCountry': 'TR' },
      ...(event.lat != null && event.lon != null ? { geo: { '@type': 'GeoCoordinates', 'latitude': event.lat, 'longitude': event.lon } } : {}),
    },
    // A doubtful price is shown to people with a warning; here there is no room for one.
    'offers': s.offers.filter(o => o.priceMin != null && !o.suspect).map(o => ({
      '@type': 'Offer',
      'url': o.url,
      'price': o.priceMin,
      'priceCurrency': 'TRY',
      'availability': `https://schema.org/${o.soldOut ? 'SoldOut' : 'InStock'}`,
      'seller': { '@type': 'Organization', 'name': sellerName(o.source) },
    })),
  }))
}

/** JSON for a script tag: sellers' texts must not be able to close it. */
export const scriptJson = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
