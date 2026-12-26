// Who performs, from what sellers write in the performer field: that also holds halls, fairs, play names and tour names.
import { fold } from './text.ts'

/** Words no act carries. The rest of the rules are in build.ts. */
const NOT_AN_ACT = /\b(fuari|konferans\w*|serisi|kasabasi|experience|basket|hotel|otel|aksm|candle of love)\b|\bkm$|^(zorlu psm|gopsm|zaman makinesi|sheraton)\b/
/** Looked over by hand: names of plays, parties and shows, not of who is on stage. */
const TITLES = new Set([
  'Ailecek Eğlenceni Seç!', 'Astra Lumina Istanbul', 'Aşkı Memnu', 'Büyük Final GenM Doğrulama Süreci', 'Çalıkuşu Kanatların Kalbinde', 'Dansın Ritmi',
  'Hisseli Harikalar Kumpanyası Aralık', 'Kayahanı Beklerken', 'Milenaya Mektuplar', 'Musicandle Concerts', 'On Ice', 'Paris Geceleri İstanbulda',
  'Rock&Roll', 'Sanat Performans’ta 90’lar', 'Sanat ve Tarihin Kapılarını Aralayın!', 'Seksen Günde Dünya Turu', 'Şıngır Şıngır Beyoğlu',
  'Tarlabaşıydı Juliet', 'Ve Ben Yalnız', 'Wicked the Musical', 'You May Kiss The Bride',
].map(fold))
/** One act under several spellings, or with the name of its show attached. */
const SAME = new Map(Object.entries({
  'B.izlik Masalar Sıla': 'Bizlik Masalar Sıla', 'Baturay Özdemir MASKARA': 'Baturay Özdemir', 'Esra Kaya Deniyorum': 'Esra Kaya', 'Faruk Sofuğlu': 'Faruk Sofuoğlu',
  'GPOL': 'G-POL', 'Güncel Günsel Artıktay': 'Güncel Gürsel Artıktay', 'Güncel Güsel Artıktay': 'Güncel Gürsel Artıktay', 'İbrahim Büyükak Bakıcaz': 'İbrahim Büyükak',
  'Kenan Doğulu Symphonity': 'Kenan Doğulu', 'Madrigal Sana Ait Bir Tur': 'Madrigal', 'Mario Frangulis': 'Mario Frangoulis', 'Modundayız Sunar: JayJay Johanson': 'Jay Jay Johanson',
  'Murda Türkiye Tour': 'Murda', 'Naïka': 'Naika', 'Onurr Methiyeler': 'Onurr', 'Pinhani Yaş Sınırsız': 'Pinhani', 'Sefa Doğanay Show': 'Sefa Doğanay', 'Tan Taşçı TACHO': 'Tan Taşçı', 'Yalın Bir Büyülü Gece': 'Yalın', 'Bagjan Oktyabr Ruh Terapisi': 'Bagjan Oktyabr', 'Meksika Açmazı İyi Misin?': 'Meksika Açmazı',
  'Tek Hücreliler Aşkım Kapışmak': 'Aşkım Kapışmak', 'Tuluyhan Uğurlu Konyada': 'Tuluyhan Uğurlu', 'Yusuf Bilal AltıntaşEntel Maganda': 'Yusuf Bilal Altıntaş',
}).map(([from, to]) => [fold(from), to]))
/** "Kemal Ayça StandUp", "Pinhani Akustik", "Yusuf Demirkıran Tek Kişilik Stand Up". Not "Show": "Underwater Bubble Show" is a name. */
const KIND_OF_SHOW = /\s+((tek kişilik\s+)?stand[ -]?up|tek kişilik(\s+gösteri)?|akustik|matine)$/iu

/** The act a performer entry stands for, or null when it is none. `known` says whether a name also stands on its own somewhere. */
export function actName(raw: string, known: (name: string) => boolean): string | null {
  let name = raw.replace(/[\s–-]+$/, '')
  while (KIND_OF_SHOW.test(name)) name = name.replace(KIND_OF_SHOW, '').trim()
  // "Yalın - Bir Büyülü Gece": the act and what this night is called.
  const [act, rest] = name.split(/\s+[-–]\s+/, 2)
  if (rest && known(act!)) name = act!
  name = SAME.get(fold(name)) ?? name
  const key = fold(name)
  return !key || NOT_AN_ACT.test(key) || TITLES.has(key) ? null : name
}
