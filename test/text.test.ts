import { describe, expect, it } from 'vitest'
import { fromSeller, fromTitle, genreFromTitle, notAConcert } from '../core/categories.ts'
import { isPushService } from '../core/push.ts'
import { cityOf, cleanTitle, districtOf, editDistance, fold, istanbulSide, namedDistrict, plainText, tidy, titleTokens, venueTokens } from '../core/text.ts'

describe('fold', () => {
  it('treats Turkish and ASCII spellings alike', () => {
    expect(fold('İSTANBUL')).toBe('istanbul')
    expect(fold('Istanbul')).toBe('istanbul')
    expect(fold('Şişli Çağdaş Öğrenci')).toBe('sisli cagdas ogrenci')
  })

  it('composes decomposed letters first', () => expect(fold('Beşiktaş JK')).toBe('besiktas jk'))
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

  it('falls back to a neighbourhood, but a district name wins', () => {
    expect(districtOf('Bostancı Gösteri Merkezi')).toBe('Kadıköy')
    expect(districtOf('Hayal Kahvesi Aqua Florya')).toBe('Bakırköy')
    expect(districtOf('Caddebostan Mah. Bağdat Cd., Kadıköy')).toBe('Kadıköy')
    expect(districtOf('Maslak, 34475 Sarıyer')).toBe('Sarıyer')
  })

  it('does not guess the city from a neighbourhood alone', () => {
    expect(namedDistrict('Bostancı Gösteri Merkezi')).toBeNull()
    expect(namedDistrict('Kadıköy Sineması')).toBe('Kadıköy')
  })
})

describe('istanbulSide', () => {
  it('trusts the district over the longitude', () => {
    expect(istanbulSide(41.04, 29.05, 'Beşiktaş')).toBe('Avrupa')
    expect(istanbulSide(null, null, 'Kadıköy')).toBe('Anadolu')
    expect(istanbulSide(41.01, 28.98)).toBe('Avrupa')
    expect(istanbulSide(null, null)).toBeNull()
  })
  it('follows the bend of the strait', () => {
    expect(istanbulSide(40.99, 29.026)).toBe('Anadolu') // Kadıköy, Moda
    expect(istanbulSide(41.023, 29.015)).toBe('Anadolu') // Üsküdar
    expect(istanbulSide(41.042, 29.007)).toBe('Avrupa') // Beşiktaş
    expect(istanbulSide(41.12, 29.05)).toBe('Avrupa') // İstinye
    expect(istanbulSide(41.084, 29.068)).toBe('Anadolu') // Kandilli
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
    expect(fromSeller('biletinial', 'spor')?.cat).toBe('spor')
    expect(fromSeller('passo', 'Futbol TRENDYOL SÜPER LİG')).toEqual({ cat: 'spor', sub: 'futbol' })
    expect(fromSeller('passo', 'Diğer İKSV FİLM')?.cat).toBe('film')
    expect(fromSeller('bubilet', 'Stand Up')?.cat).toBe('standup')
  })
  it('treats an unknown Bugece genre as a night out', () => expect(fromSeller('bugece', 'Hardgroove')?.cat).toBe('parti'))
  it('reads hints from the title', () => {
    expect(fromTitle('Tıktok Quız Nıght')?.cat).toBe('parti')
    expect(fromTitle('Teknede Yılbaşı Balosu')?.cat).toBe('parti')
    expect(fromTitle("Mehmet Sindel'le Sinema Geceleri - Korku Sineması")?.cat).toBe('film')
    expect(fromTitle('Çevre Koleji 20. Uluslararası ELT Konferansı')).toEqual({ cat: 'atolye', sub: 'seminer' })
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

describe('character references', () => {
  it('decodes valid ones and does not throw on ones outside Unicode', () => {
    expect(tidy('Sezen Aks&#x131; &#305;')).toBe('Sezen Aksı ı')
    expect(tidy('a &#99999999; b &#x110000; c')).toBe('a � b � c')
    expect(plainText('<p>Uzun bir açıklama metni &#99999999; burada</p>')).toBe('Uzun bir açıklama metni � burada')
  })
})

describe('concerts', () => {
  it('sends workshops and parties filed under music where they belong', () => {
    expect(notAConcert('Heykel Atölyesi Yaş Grubu: 7-12')?.cat).toBe('atolye')
    expect(notAConcert('Club Inferno Konya - New Year Party')?.cat).toBe('parti')
    expect(notAConcert('Burhan Berken Yılbaşı Batman Özel Konseri')).toBeNull()
    expect(notAConcert('Duman')).toBeNull()
  })
  it('reads a genre from the title only when it is named', () => {
    expect(genreFromTitle('Ege Türküleri')).toBe('thm')
    expect(genreFromTitle('Yeni Türkü Samsun Konseri')).toBeNull()
    expect(genreFromTitle('Live Jazz Night')).toBe('caz')
    expect(genreFromTitle('Duman')).toBeNull()
  })
})
