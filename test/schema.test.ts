import { describe, expect, it } from 'vitest'
import { eventSchema, scriptJson } from '../app/utils/schema.ts'

describe('what search engines are told', () => {
  const event = { title: 'Duman', venue: 'JJ Arena', city: 'İstanbul', district: 'Ataşehir', lat: 41, lon: 29.1, image: null }
  const offer = { source: 'biletix', url: 'https://b.test', priceMin: 900, soldOut: 0, suspect: 0 }
  it('gives the local start time, and only prices that can be trusted', () => {
    const [s] = eventSchema(event, [{ startsAt: '2027-01-05T21:00', offers: [offer, { ...offer, priceMin: 50, suspect: 1 }, { ...offer, priceMin: null }, { ...offer, soldOut: 1 }] }], 'https://t.test/e/1', s => s)
    expect(s!.startDate).toBe('2027-01-05T21:00:00+03:00')
    expect(s!.offers.map(o => [o.price, o.availability.split('/').pop()])).toEqual([[900, 'InStock'], [900, 'SoldOut']])
  })
  it('cannot be escaped from by a title', () => {
    const json = scriptJson({ name: '</script><script>alert(1)</script>' })
    expect(json).not.toContain('<')
    expect(JSON.parse(json).name).toContain('</script>')
  })
})
