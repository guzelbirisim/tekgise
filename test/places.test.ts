// Repairs for names and places as sellers send them; every case here was seen in the live data.
import { describe, expect, it } from 'vitest'
import { fixCoords, settlePlace } from '../core/places.ts'
import { tidy } from '../core/text.ts'

describe('tidy', () => {
  it('decodes entities, once or twice encoded', () => {
    expect(tidy('Buvons Bistro &amp; Cafe')).toBe('Buvons Bistro & Cafe')
    expect(tidy('11. STEPFORWARD&gt;&gt;')).toBe('11. STEPFORWARD>>')
    expect(tidy('Rock &amp;amp; Roll')).toBe('Rock & Roll')
  })
  it('drops newlines and invisible padding', () => {
    expect(tidy('Masumiyet Müzesi\n')).toBe('Masumiyet Müzesi')
    expect(tidy('Bi\'nevi Sahneㅤㅤㅤ')).toBe('Bi\'nevi Sahne')
    expect(tidy('Zorlu PSM​ ')).toBe('Zorlu PSM')
  })
})

describe('fixCoords', () => {
  it('keeps good coordinates and swaps reversed ones', () => {
    expect(fixCoords(41.03, 28.98)).toEqual({ lat: 41.03, lon: 28.98 })
    expect(fixCoords(28.98, 41.03)).toEqual({ lat: 41.03, lon: 28.98 })
  })
  it('puts back a missing decimal point', () => {
    const p = fixCoords(409902813085199, 29026455583963970) as { lat: number, lon: number }
    expect(p.lat).toBeCloseTo(40.99, 2)
    expect(p.lon).toBeCloseTo(29.026, 2)
    expect((fixCoords(41.10895, 2900718) as { lon: number }).lon).toBeCloseTo(29.007, 2)
  })
  it('drops placeholders and copies', () => {
    expect(fixCoords(0, 0)).toBeNull()
    expect(fixCoords(40.98, 40.98)).toBeNull()
    expect(fixCoords(32.7, 6830)).toBeNull()
    expect(fixCoords(null, 29)).toBeNull()
  })
  it('recognises a venue abroad', () => expect(fixCoords(48.19, 11.59)).toBe('abroad'))
})

describe('settlePlace', () => {
  it('trusts the coordinates over a catalogue city when the venue name says nothing', () => {
    const r = { city: 'Ankara', venue: 'L\'alibi Meşelipark', lat: 40.226, lon: 28.952 }
    settlePlace(r)
    expect(r.city).toBe('Bursa')
  })
  it('drops coordinates that contradict a city the venue name gives', () => {
    const r = { city: 'Ankara', venue: 'Holly Stone Performance Hall Ankara', lat: 41.08, lon: 29.03 }
    settlePlace(r)
    expect([r.city, r.lat]).toEqual(['Ankara', null])
  })
  it('leaves a venue far out in a large province alone', () => {
    const r = { city: 'Antalya', venue: 'Alanya Kültür Merkezi', lat: 36.54, lon: 32.0 }
    settlePlace(r)
    expect([r.city, r.lat]).toEqual(['Antalya', 36.54])
  })
})
