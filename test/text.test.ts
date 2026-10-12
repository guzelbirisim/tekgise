import { describe, expect, it } from 'vitest'
import { fromSeller, fromTitle } from '../core/categories.ts'
import { isPushService } from '../core/push.ts'
import { cityOf, cleanTitle, districtOf, editDistance, fold, plainText, titleTokens, venueTokens } from '../core/text.ts'

describe('fold', () => {
  it('treats Turkish and ASCII spellings alike', () => {
    expect(fold('İSTANBUL')).toBe('istanbul')
    expect(fold('Istanbul')).toBe('istanbul')
    expect(fold('Şişli Çağdaş Öğrenci')).toBe('sisli cagdas ogrenci')
  })
})

describe('cityOf', () => {
  it.each([
    ['İstanbul Avrupa', 'İstanbul'],
    ['Istanbul', 'İstanbul'],
    ['Bonus Parkorman - Konser | Maslak | İstanbul', 'İstanbul'],
    ['Maslak, Büyükdere Cd. No: 263, 34475 SARIYER/İstanbul', 'İstanbul'],
    ['alanya', 'Antalya'],
    ['Girne', 'KKTC'],
    ['K.Maraş değil ama Kahramanmaraş', 'Kahramanmaraş'],
  ])('%s → %s', (raw, city) => expect(cityOf(raw)).toBe(city))

  it('returns null when no province is named', () => expect(cityOf('Volkswagen Arena')).toBeNull())
})

describe('districtOf', () => {
  it('finds the İstanbul district in an address', () => {
    expect(districtOf('Maslak, Büyükdere Cd. No: 263, 34475 SARIYER/İstanbul')).toBe('Sarıyer')
    expect(districtOf(null, 'PENDİK')).toBe('Pendik')
    expect(districtOf('Kızılay, Ankara')).toBeNull()
  })
})

describe('titleTokens', () => {
  it('drops filler so sellers that add "Konseri" still match', () => {
    expect(titleTokens('Duman Konseri')).toEqual(['duman'])
    expect(titleTokens('Duman')).toEqual(['duman'])
  })
  it('keeps something for titles made of single letters', () => expect(titleTokens('O.M.G')).toEqual(['omg']))
  it('ignores generic venue words', () => expect(venueTokens('Beylikdüzü Atatürk Kültür ve Sanat Merkezi')).toEqual(['beylikduzu']))
})

describe('cleanTitle', () => {
  it('removes a trailing city and fixes shouting', () => {
    expect(cleanTitle('Teoman | Mersin')).toBe('Teoman')
    expect(cleanTitle('BİR AİLE PROVASI: YAŞAYIN GİTSİN')).toBe('Bir Aile Provası: Yaşayın Gitsin')
  })
})

describe('editDistance', () => {
  it('counts a missing letter and a swap as one mistake each', () => {
    expect(editDistance('sezn', 'sezen', 2)).toBe(1)
    expect(editDistance('tarakn', 'tarkan', 2)).toBe(1)
    expect(editDistance('duman', 'duman', 2)).toBe(0)
  })
  it('gives up early past the limit', () => expect(editDistance('duman', 'teoman', 1)).toBe(2))
})

describe('plainText', () => {
  it('keeps words and paragraphs, drops tags and entities', () => {
    expect(plainText('<p><strong>Yan Rol</strong> bir tiyatro oyunudur.</p><p>İkinci &amp; son paragraf.</p>')).toBe('Yan Rol bir tiyatro oyunudur.\nİkinci & son paragraf.')
  })
  it('treats a stub as no description', () => expect(plainText('<p>Duman</p>')).toBeNull())
})

describe('categories', () => {
  it('maps each seller\'s own labels', () => {
    expect(fromSeller('biletix', 'rock$MUSIC')).toEqual({ cat: 'konser', sub: 'rock' })
    expect(fromSeller('biletix', 'stand_up$ART')).toEqual({ cat: 'standup', sub: null })
    expect(fromSeller('biletinial', 'opera-bale')).toEqual({ cat: 'opera-dans', sub: null })
    expect(fromSeller('passo', 'Futbol TRENDYOL SÜPER LİG')).toEqual({ cat: 'spor', sub: 'futbol' })
    expect(fromSeller('passo', 'Diğer İKSV FİLM')?.cat).toBe('film')
    expect(fromSeller('bubilet', 'Stand Up')?.cat).toBe('standup')
  })
  it('treats an unknown Bugece genre as a night out', () => expect(fromSeller('bugece', 'Hardgroove')?.cat).toBe('parti'))
  it('reads hints from the title', () => {
    expect(fromTitle('Candlelight: Vivaldi')).toEqual({ cat: 'konser', sub: 'klasik' })
    expect(fromTitle('Leonardo Da Vinci Dijital Sanat Sergisi')?.cat).toBe('sergi')
    expect(fromTitle('Duman')).toBeNull()
  })
})

describe('push subscriptions', () => {
  it('accepts each browser vendor\'s push service', () => {
    expect(isPushService('https://fcm.googleapis.com/fcm/send/abc')).toBe(true)
    expect(isPushService('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true)
    expect(isPushService('https://web.push.apple.com/abc')).toBe(true)
    expect(isPushService('https://db5p.notify.windows.com/w/?token=abc')).toBe(true)
  })
  it('refuses anything else, so the server cannot be pointed at an arbitrary address', () => {
    expect(isPushService('https://127.0.0.1/admin')).toBe(false)
    expect(isPushService('http://fcm.googleapis.com/fcm/send/abc')).toBe(false)
    expect(isPushService('https://fcm.googleapis.com:8443/x')).toBe(false)
    expect(isPushService('https://fcm.googleapis.com.evil.example/x')).toBe(false)
    expect(isPushService('https://user@fcm.googleapis.com/x')).toBe(false)
    expect(isPushService('not a url')).toBe(false)
  })
})
