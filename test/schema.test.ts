import { describe, expect, it } from 'vitest'
import { landingName, landingOf, landingPath } from '../app/utils/landing.ts'
import { posterSrc } from '../core/poster-src.ts'
import { breadcrumbs, eventSchema, scriptJson } from '../app/utils/schema.ts'

describe('what search engines are told', () => {
  const event = { title: 'Duman', venue: 'JJ Arena', city: 'İstanbul', district: 'Ataşehir', lat: 41, lon: 29.1, image: null }
  const offer = { source: 'biletix', url: 'https://b.test', priceMin: 900, soldOut: 0, suspect: 0 }
  it('gives the local start time, and only prices that can be trusted', () => {
    const [s] = eventSchema(event, [{ startsAt: '2027-01-05T21:00', offers: [offer, { ...offer, priceMin: 50, suspect: 1 }, { ...offer, priceMin: null }, { ...offer, soldOut: 1 }] }], 'https://t.test/e/1', s => s)
    expect(s!.startDate).toBe('2027-01-05T21:00:00+03:00')
    expect(s!.offers.map(o => [o.price, o.availability.split('/').pop()])).toEqual([[900, 'InStock'], [900, 'SoldOut']])
  })
  it('says who performs, and where a page sits', () => {
    expect(eventSchema(event, [{ startsAt: '2027-01-05T21:00', offers: [offer] }], 'u', s => s, [{ name: 'Duman' }])[0]!.performer).toEqual([{ '@type': 'PerformingGroup', 'name': 'Duman' }])
    expect(breadcrumbs('https://t.test', [['Duman', '/sanatci/duman']]).itemListElement.map(i => [i.position, i.item])).toEqual([[1, 'https://t.test/'], [2, 'https://t.test/sanatci/duman']])
  })
  it('has a page for one city and one category, and for nothing finer', () => {
    expect(landingOf({ kategori: 'konser', sehir: 'Ankara' })).toEqual({ city: 'Ankara', cat: 'konser', when: null })
    expect(landingOf({})).toEqual({ city: null, cat: null, when: null })
    expect(landingOf({ sehir: 'Ankara', zaman: 'hafta-sonu' })).toEqual({ city: 'Ankara', cat: null, when: 'hafta-sonu' })
    // Trackers added by other apps, and the page number, do not make it another page.
    expect(landingOf({ sehir: 'Ankara', utm_source: 'x', fbclid: 'y', sayfa: '2' })).toEqual({ city: 'Ankara', cat: null, when: null })
    for (const q of [{ sehir: 'Ankara,İzmir' }, { sehir: 'Ankara', fiyat: '500' }, { kategori: 'diger' }, { kategori: 'yok' }, { zaman: 'bu-ay' }, { zaman: 'bugun', kategori: 'konser' }, { q: 'duman', utm_source: 'x' }, { sehir: ['a', 'b'] }, { sehir: '' }]) expect(landingOf(q)).toBeNull()
    expect(landingName('Ankara', 'konser')).toBe('Ankara konserleri')
    expect(landingName('Ankara', null, 'bugun')).toBe("Ankara'da bugünkü etkinlikler")
    expect(landingPath('İzmir', null, 'bugun')).toBe('/?sehir=%C4%B0zmir&zaman=bugun')
    expect(landingPath('İzmir', 'tiyatro')).toBe('/?sehir=%C4%B0zmir&kategori=tiyatro')
  })
  it('cannot be escaped from by a title', () => {
    const json = scriptJson({ name: '</script><script>alert(1)</script>' })
    expect(json).not.toContain('<')
    expect(JSON.parse(json).name).toContain('</script>')
  })
})

it('asks each seller for a small poster in its own way', () => {
  expect(posterSrc('https://cdn.bubilet.com.tr/cdn-cgi/image/width=1200%2Cquality=100%2Cformat=auto/files/a.png', 320)).toBe('https://cdn.bubilet.com.tr/cdn-cgi/image/width=320%2Cquality=80%2Cformat=auto/files/a.png')
  expect(posterSrc('https://image.passo.com.tr/api/r/tr/p/event/a.jpg?w=760&h=400', 320)).toBe('https://image.passo.com.tr/api/r/tr/p/event/a.jpg?w=320&h=168')
  expect(posterSrc('https://www.biletix.com/a b.jpg', 640)).toBe('/poster/640.webp?u=https%3A%2F%2Fwww.biletix.com%2Fa%20b.jpg')
  expect(posterSrc('https://assets.bubilet.com.tr/not-found.svg', 320)).toBe('https://assets.bubilet.com.tr/not-found.svg')
})
