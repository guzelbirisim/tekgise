import { describe, expect, it } from 'vitest'
import { landingName, landingOf, landingPath } from '../app/utils/landing.ts'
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
    expect(landingOf({ kategori: 'konser', sehir: 'Ankara' })).toEqual({ city: 'Ankara', cat: 'konser' })
    expect(landingOf({})).toEqual({ city: null, cat: null })
    for (const q of [{ sehir: 'Ankara,İzmir' }, { sehir: 'Ankara', fiyat: '500' }, { kategori: 'diger' }, { kategori: 'yok' }, { sehir: ['a', 'b'] }, { sehir: '' }]) expect(landingOf(q)).toBeNull()
    expect(landingName('Ankara', 'konser')).toBe('Ankara konserleri')
    expect(landingPath('İzmir', 'tiyatro')).toBe('/?sehir=%C4%B0zmir&kategori=tiyatro')
  })
  it('cannot be escaped from by a title', () => {
    const json = scriptJson({ name: '</script><script>alert(1)</script>' })
    expect(json).not.toContain('<')
    expect(JSON.parse(json).name).toContain('</script>')
  })
})
