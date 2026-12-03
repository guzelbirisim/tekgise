// İstanbul's districts and the side of the Bosphorus each lies on. Shared by the build step and the site.

export type Side = 'Avrupa' | 'Anadolu'

export const ISTANBUL_DISTRICTS: Record<Side, string[]> = {
  Avrupa: ['Arnavutköy', 'Avcılar', 'Bağcılar', 'Bahçelievler', 'Bakırköy', 'Başakşehir', 'Bayrampaşa', 'Beşiktaş', 'Beylikdüzü', 'Beyoğlu', 'Büyükçekmece', 'Çatalca', 'Esenler', 'Esenyurt', 'Eyüpsultan', 'Fatih', 'Gaziosmanpaşa', 'Güngören', 'Kağıthane', 'Küçükçekmece', 'Sarıyer', 'Silivri', 'Sultangazi', 'Şişli', 'Zeytinburnu'],
  Anadolu: ['Adalar', 'Ataşehir', 'Beykoz', 'Çekmeköy', 'Kadıköy', 'Kartal', 'Maltepe', 'Pendik', 'Sancaktepe', 'Sultanbeyli', 'Şile', 'Tuzla', 'Ümraniye', 'Üsküdar'],
}

const SIDE_BY_DISTRICT = new Map<string, Side>(Object.entries(ISTANBUL_DISTRICTS).flatMap(([side, names]) => names.map(n => [n, side as Side] as const)))

export const sideOfDistrict = (district: string | null | undefined): Side | null => (district ? SIDE_BY_DISTRICT.get(district) ?? null : null)

/**
 * Neighbourhoods that venue names and addresses use in place of the district: "Bostancı Gösteri Merkezi",
 * "Galium Kuruçeşme". Only used for venues already known to be in İstanbul, and never ordinary words (no "Moda", "Bebek", "Yıldız").
 * Keys are folded (see fold() in text.ts).
 */
export const ISTANBUL_NEIGHBOURHOODS: Record<string, string> = {
  bostanci: 'Kadıköy', caddebostan: 'Kadıköy', goztepe: 'Kadıköy', yeldegirmeni: 'Kadıköy', kozyatagi: 'Kadıköy', suadiye: 'Kadıköy', erenkoy: 'Kadıköy', feneryolu: 'Kadıköy', kalamis: 'Kadıköy', haydarpasa: 'Kadıköy',
  etiler: 'Beşiktaş', ortakoy: 'Beşiktaş', kurucesme: 'Beşiktaş', akatlar: 'Beşiktaş', balmumcu: 'Beşiktaş', dikilitas: 'Beşiktaş', abbasaga: 'Beşiktaş', ulus: 'Beşiktaş',
  taksim: 'Beyoğlu', karakoy: 'Beyoğlu', galata: 'Beyoğlu', cihangir: 'Beyoğlu', tophane: 'Beyoğlu', kasimpasa: 'Beyoğlu', istiklal: 'Beyoğlu', pera: 'Beyoğlu', haskoy: 'Beyoğlu',
  harbiye: 'Şişli', nisantasi: 'Şişli', mecidiyekoy: 'Şişli', bomonti: 'Şişli', esentepe: 'Şişli',
  maslak: 'Sarıyer', istinye: 'Sarıyer', istinyepark: 'Sarıyer', tarabya: 'Sarıyer', zekeriyakoy: 'Sarıyer', rumelihisari: 'Sarıyer', emirgan: 'Sarıyer',
  florya: 'Bakırköy', atakoy: 'Bakırköy', yesilkoy: 'Bakırköy',
  sultanahmet: 'Fatih', eminonu: 'Fatih', balat: 'Fatih', cankurtaran: 'Fatih', kumkapi: 'Fatih', beyazit: 'Fatih', sirkeci: 'Fatih', laleli: 'Fatih', cibali: 'Fatih',
  kuzguncuk: 'Üsküdar', beylerbeyi: 'Üsküdar', cengelkoy: 'Üsküdar', altunizade: 'Üsküdar', nakkastepe: 'Üsküdar',
  idealtepe: 'Maltepe', kucukyali: 'Maltepe',
  anadoluhisari: 'Beykoz', kanlica: 'Beykoz', polonezkoy: 'Beykoz',
  kemerburgaz: 'Eyüpsultan', buyukada: 'Adalar', heybeliada: 'Adalar',
}
