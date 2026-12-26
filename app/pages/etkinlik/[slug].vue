<script setup lang="ts">
interface Offer { source: string, url: string, session: string, startsAt: string, venue: string, priceMin: number | null, priceMax: number | null, soldOut: number, detailed: number, suspect: number, seriesPrice: number, listPrice: number, checkedAt: string | null, oldSince: string | null }
interface Change { kind: string, old: string, new: string, at: string }

// The short address opens the page too; the server sends a first visit on to the full one.
definePageMeta({ alias: ['/e/:slug'] })
const route = useRoute()
const favorites = useFavorites()
const request = useLazyFetch<{ event: any, offers: Offer[], nearby: any[], similar: any[], artists: { slug: string, name: string }[], changes: Change[], prices: { session: string, steps: { at: string, price: number | null, source: string | null }[] }[] }>(`/api/events/${eventIdOf(String(route.params.slug))}`)
const { data, error, status, refresh } = request
useMissing(request)
useInterest('event', () => data.value?.event.id)

// Only read inside the part of the page that is shown once the data is there.
const event = computed(() => data.value!.event)
const cat = computed(() => categoryOf(event.value.cat))
const sub = computed(() => (event.value.sub ? cat.value.subs[event.value.sub] : null))

// One row per session; inside it, one line per seller, cheapest first. A seller that gives another hour for the same
// show sits in the same row, with its own hour beside its name.
const sessions = computed(() => {
  const map = new Map<string, Offer[]>()
  for (const o of data.value!.offers) map.set(o.session, [...(map.get(o.session) ?? []), o])
  return [...map.entries()].map(([startsAt, offers]) => {
    const bySeller = new Map<string, Offer>()
    // Per seller, the cheapest ticket still on sale; a sold-out row only when nothing else is left.
    const better = (o: Offer, than: Offer) => o.soldOut - than.soldOut || (o.priceMin ?? Infinity) - (than.priceMin ?? Infinity)
    for (const o of offers) if (!bySeller.has(o.source) || better(o, bySeller.get(o.source)!) < 0) bySeller.set(o.source, o)
    // A price far below the other sellers is listed last: it is usually an add-on, not the ticket.
    return { startsAt, offers: [...bySeller.values()].sort((a, b) => a.soldOut - b.soldOut || a.suspect - b.suspect || (a.priceMin ?? Infinity) - (b.priceMin ?? Infinity)) }
  })
})
const LIMIT = 6
const showAll = ref(false)
const shown = computed(() => (showAll.value ? sessions.value : sessions.value.slice(0, LIMIT)))

// Only prices for this very session compete; a seller's one price for all dates may belong to another day.
// Nor does one from a seller that could not be reached lately.
// A price-list minimum may be sold out, so it never wins, and nothing below it can be called the cheapest either.
const cheapest = (offers: Offer[]) => {
  const priced = offers.filter(o => !o.soldOut && !o.suspect && !o.oldSince && !o.seriesPrice && o.priceMin != null)
  return priced.length > 1 && !priced[0]!.listPrice && priced[0]!.priceMin! < priced[1]!.priceMin! ? priced[0] : null
}
const priceText = (o: Offer) => {
  if (o.priceMin == null) return 'Fiyat sitede'
  if (o.seriesPrice || o.listPrice) return `${lira(o.priceMin)}'den`
  return o.priceMax && o.priceMax > o.priceMin ? `${lira(o.priceMin)} – ${lira(o.priceMax)}` : lira(o.priceMin)
}
const mapUrl = computed(() => mapsUrl(event.value.venue, event.value.city))
const saved = computed(() => favorites.has(event.value.id))
const me = useMe()

// The oldest check among the sellers is the honest answer to "how fresh are these prices".
const checked = computed(() => {
  const times = data.value!.offers.map(o => o.checkedAt).filter(Boolean).sort()
  return times.length ? ago(times[0]) : ''
})
const unreached = computed(() => [...new Set(data.value!.offers.filter(o => o.oldSince).map(o => sellerName(o.source)))])
// What a friend needs to know at a glance; the link's own preview adds the poster and the price.
const shareText = computed(() => {
  const first = sessions.value[0]
  return [event.value.title, first && `${dayShort(first.startsAt)} ${timeOf(first.startsAt)}`, [event.value.venue, event.value.venue?.includes(event.value.city) ? null : event.value.city].filter(Boolean).join(', ')].filter(Boolean).join(' · ')
})
// The price history says it better, and per date: an event's lowest price also rises when a cheap date passes.
const changes = computed(() => data.value!.changes.filter(c => !c.kind.startsWith('price_') || (!data.value!.prices.length && sessions.value.length === 1)))
const longText = ref(false)
const calendarLink = (startsAt: string) => `/takvim/${event.value.id}.ics?t=${encodeURIComponent(startsAt)}`

const site = useRuntimeConfig().public.siteUrl
const sellerName = (s: string) => SELLER_NAMES[s] ?? s
useSeo(() => {
  if (!data.value) return { title: error.value ? 'Bu etkinlik artık listede yok – tekgişe' : 'tekgişe' }
  const e = event.value, first = sessions.value[0], path = eventPath(e)
  const sellers = [...new Set(data.value.offers.map(o => sellerName(o.source)))]
  const where = [e.venue, e.city].filter(Boolean).join(', ')
  const when = first ? `${dayShort(first.startsAt)} ${timeOf(first.startsAt)}${sessions.value.length > 1 ? ` ve ${sessions.value.length - 1} tarih daha` : ''}` : ''
  return {
    // The date tells apart the many shows with the same name in the same city.
    title: `${e.title}${e.city && !e.title.toLocaleLowerCase('tr').includes(e.city.toLocaleLowerCase('tr')) ? ` ${e.city}` : ''} biletleri${first ? `, ${dayShort(first.startsAt)}` : ''} – tekgişe`,
    description: `${[e.title, where, when].filter(Boolean).join(' · ')}. ${sellers.length > 1 ? `${joinNames(sellers)} fiyatlarını karşılaştır` : `Bilet: ${sellers[0] ?? 'satıcıda'}`}${e.priceMin ? `, ${lira(e.priceMin)}'den başlayan fiyatlar` : ''}.`,
    path, image: e.image, index: sessions.value.length > 0,
    schema: [
      ...eventSchema(e, sessions.value.slice(0, 10), site + path, sellerName, data.value.artists),
      breadcrumbs(site, [...(e.city ? [[landingName(e.city, null), landingPath(e.city, null)] as [string, string]] : []), [e.title, path]]),
    ],
  }
})
</script>

<template>
  <main v-if="!data && status === 'pending'" class="wrap layout waiting" aria-busy="true">
    <div class="art"><div class="bone poster" /></div>
    <div class="info">
      <div class="bone chips" />
      <div class="bone title" />
      <div class="bone block" />
      <div class="bone ticket-bone" />
      <div class="bone ticket-bone" />
    </div>
  </main>
  <TornTicket v-else-if="unreachable(error)" stub="Yok" title="Bağlantı yok" text="Bu sayfa daha önce açılmadığı için çevrimdışı gösterilemiyor.">
    <button type="button" class="chip is-on" @click="refresh()">Tekrar dene</button>
  </TornTicket>
  <TornTicket v-else-if="!data" stub="404" title="Bu etkinlik artık listede yok" text="Tarihi geçmiş ya da satıcı kaldırmış olabilir. Aynı etkinlik başka bir tarihle eklendiyse yukarıdan arayıp bulabilirsin.">
    <NuxtLink to="/" class="chip is-on">Tüm etkinlikler</NuxtLink>
  </TornTicket>
  <main v-else class="page">
    <div v-if="event.image" class="glow" aria-hidden="true"><img :src="posterSrc(event.image, 320)" alt="" referrerpolicy="no-referrer"></div>

    <div class="wrap layout">
      <div class="art">
        <Poster :src="event.image" :cat="event.cat" :alt="event.title" sizes="(max-width: 860px) 300px, 400px" eager />
      </div>

      <div class="info">
        <p class="tags">
          <NuxtLink v-if="event.city" :to="{ path: '/', query: { sehir: event.city } }" class="chip small city"><Icon name="ph:map-pin-fill" />{{ event.city }}</NuxtLink>
          <NuxtLink :to="{ path: '/', query: { kategori: cat.id } }" class="chip small"><Icon :name="cat.icon" :style="{ color: `hsl(${cat.hue} 85% 68%)` }" />{{ cat.label }}</NuxtLink>
          <NuxtLink v-if="sub" :to="{ path: '/', query: { kategori: cat.id, tur: event.sub } }" class="chip small">{{ sub }}</NuxtLink>
          <span v-if="event.soldOut" class="chip small out">Tükendi</span>
        </p>
        <h1>{{ event.title }}</h1>

        <p v-if="data.artists.length" class="artists">
          <NuxtLink v-for="a in data.artists" :key="a.slug" :to="`/sanatci/${a.slug}`" class="chip small"><Icon name="ph:user-sound-fill" />{{ a.name }}</NuxtLink>
        </p>

        <div class="venue">
          <Icon name="ph:map-pin-fill" class="pin" />
          <p class="place">
            <NuxtLink v-if="event.venueSlug" :to="`/mekan/${event.venueSlug}`"><strong>{{ event.venue }}</strong></NuxtLink>
            <strong v-else>{{ event.venue || 'Mekan belirtilmemiş' }}</strong>
            <span v-if="event.city"><template v-if="event.district">{{ event.district }}, </template>{{ event.city }}<template v-if="event.side"> ({{ event.side }} yakası)</template></span>
          </p>
          <a v-if="event.venue" class="go" :href="mapUrl" target="_blank" rel="noopener">Google Haritalar'da aç</a>
        </div>

        <section class="tickets" aria-label="Biletler">
          <h2>{{ sessions.length > 1 ? `${sessions.length} tarih` : 'Bilet' }}</h2>
          <p v-if="!sessions.length" class="gone">Yaklaşan bir tarih kalmadı.</p>

          <article v-for="s in shown" :key="s.startsAt" class="ticket">
            <div class="date">
              <span class="d tabular">{{ dayNumber(s.startsAt) }}</span>
              <span class="m">{{ monthShort(s.startsAt) }}</span>
              <span class="w">{{ weekdayShort(s.startsAt) }} <span class="tabular">{{ timeOf(s.startsAt) }}</span></span>
            </div>
            <ul class="offers">
              <li v-for="o in s.offers" :key="o.source + o.url">
                <a :href="o.url" target="_blank" rel="noopener" class="offer" @click="tellInterest('event', event.id, 'ticket')" :class="{ sold: o.soldOut }">
                  <span class="seller">{{ SELLER_NAMES[o.source] ?? o.source }}<small v-if="cheapest(s.offers) === o">En ucuz</small><small v-if="o.suspect && !o.soldOut" class="doubt" title="Diğer satıcılardan çok düşük; bilet değil ek ürün fiyatı olabilir">Fiyatı doğrula</small><small v-else-if="o.seriesPrice && !o.soldOut" class="series" title="Bu satıcı tüm tarihler için tek bir en düşük fiyat veriyor; bu tarihin fiyatı farklı olabilir">Tüm tarihler</small><small v-if="o.startsAt !== s.startsAt" class="series" title="Bu satıcı aynı gösteri için farklı bir saat veriyor">Saat {{ timeOf(o.startsAt) }}</small><small v-if="o.oldSince" class="series" title="Bu satıcıya o günden beri ulaşamadık; fiyat ve yer durumu değişmiş olabilir">Son bilgi {{ dayShort(o.oldSince) }}</small></span>
                  <span class="price tabular" :class="{ doubtful: o.suspect && !o.soldOut }" :title="o.listPrice && !o.soldOut ? 'Satıcının fiyat listesindeki en düşük kategori; tükenmiş olabilir' : undefined">{{ o.soldOut ? 'Tükendi' : priceText(o) }}</span>
                  <span class="buy">{{ o.soldOut ? 'Sayfayı aç' : 'Bilet al' }}<Icon name="ph:arrow-up-right-bold" /></span>
                </a>
              </li>
            </ul>
            <a class="cal" :href="calendarLink(s.startsAt)" :aria-label="`${dayShort(s.startsAt)} tarihini takvime ekle`"><Icon name="ph:calendar-plus-bold" />Takvime ekle</a>
          </article>

          <button v-if="sessions.length > LIMIT && !showAll" class="chip all" @click="showAll = true">Kalan {{ sessions.length - LIMIT }} tarihi göster</button>
          <p v-if="sessions.length" class="fine">
            Fiyatlar satıcının en ucuz biletidir ve hizmet bedelini içermeyebilir; son tutar satıcının sayfasında belli olur.
            <template v-if="unreached.length">{{ joinNames(unreached) }} sayfalarına bir süredir ulaşamıyoruz; oradaki fiyat ve yer durumu değişmiş olabilir.</template>
            <template v-else-if="checked">En eski kontrol {{ checked }}.</template>
          </p>
        </section>

        <PriceHistory v-if="data.prices.length" :histories="data.prices" />

        <section v-if="changes.length" class="history" aria-label="Değişiklikler">
          <h2>Neler değişti</h2>
          <ul>
            <li v-for="c in changes" :key="c.at + c.kind"><span>{{ changeText(c) }}</span><small>{{ ago(c.at) }}</small></li>
          </ul>
        </section>

        <section v-if="event.description" class="about" aria-label="Etkinlik hakkında">
          <h2>Etkinlik hakkında</h2>
          <p class="text" :class="{ clamp: !longText }">{{ event.description }}</p>
          <button v-if="event.description.length > 420 && !longText" class="read" @click="longText = true">Devamını göster</button>
          <p class="fine">Metin {{ SELLER_NAMES[event.descriptionSource] ?? 'satıcı' }} sayfasından.</p>
        </section>

        <div class="actions">
          <button class="chip save" :aria-pressed="saved" @click="favorites.toggle(event.id)">
            <Icon :name="saved ? 'ph:heart-fill' : 'ph:heart'" />{{ saved ? 'Kaydedildi' : 'Kaydet' }}
          </button>
          <ShareButton :title="event.title" :text="shareText" :path="eventPath(event)" />
        </div>
        <ReportButton :id="event.id" :key="event.id" />

        <EventFix v-if="me.admin.value" :id="event.id" :cat="event.cat" :sub="event.sub" :sellers="event.sellers" />
      </div>
    </div>

    <section v-if="data.similar.length" class="wrap nearby">
      <h2>Benzer etkinlikler</h2>
      <div class="grid"><EventCard v-for="e in data.similar" :key="e.id" :event="e" show-day /></div>
      <p class="every"><NuxtLink :to="landingPath(event.city, event.cat)">Tüm {{ landingName(event.city, event.cat) }}</NuxtLink></p>
    </section>

    <section v-if="data.nearby.length" class="wrap nearby">
      <h2><NuxtLink :to="`/mekan/${event.venueSlug}`">{{ event.venue }}</NuxtLink> sahnesinde sırada</h2>
      <div class="grid"><EventCard v-for="e in data.nearby" :key="e.id" :event="e" show-day /></div>
    </section>
  </main>
</template>

<style scoped>
.page { position: relative; }
.waiting .poster { aspect-ratio: 5 / 6; border-radius: 20px; }
.waiting .chips { width: 220px; height: 34px; border-radius: 999px; }
.waiting .title { width: min(520px, 90%); height: clamp(52px, 9vw, 96px); margin-top: 18px; border-radius: 14px; }
.waiting .block { height: 74px; margin-top: 22px; border-radius: var(--radius); }
.waiting .ticket-bone { height: 118px; margin-top: 14px; border-radius: 14px; }
.glow { position: absolute; inset: 0 0 auto; height: 560px; overflow: hidden; z-index: -1; -webkit-mask: linear-gradient(#000 20%, transparent); mask: linear-gradient(#000 20%, transparent); }
.glow img { width: 100%; height: 100%; object-fit: cover; filter: blur(70px) saturate(1.5) brightness(0.5); transform: scale(1.3); }

.layout { display: grid; grid-template-columns: minmax(0, 400px) minmax(0, 1fr); gap: clamp(24px, 5vw, 64px); align-items: start; padding-top: clamp(24px, 5vw, 56px); }
.art { position: sticky; top: calc(88px + var(--safe-top)); }
.art :deep(.poster) { border-radius: 20px; box-shadow: 0 30px 80px rgb(8 5 24 / 0.6); }

.tags { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
.chip.small { min-height: 34px; padding: 0 12px; font-size: 0.86rem; }
.out { background: var(--tukendi); border-color: var(--tukendi); color: var(--murekkep); }
h1 { font-family: var(--display); font-stretch: 78%; font-weight: 800; font-size: clamp(2.1rem, 6vw, 4.4rem); line-height: 0.98; letter-spacing: -0.025em; text-wrap: balance; }

.city { background: var(--isik); border-color: var(--isik); color: var(--murekkep); font-weight: 700; }
.artists { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 18px; }
.artists :deep(svg) { color: var(--isik); }
.venue { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 18px; padding: 14px 16px; border-radius: var(--radius); background: rgb(33 27 63 / 0.7); border: 1px solid var(--gece-3); color: var(--soluk); line-height: 1.4; }
.venue .pin { flex: none; font-size: 1.3rem; color: var(--isik); }
.place { flex: 1; min-width: 12ch; display: grid; }
.place strong { color: var(--bilet); font-weight: 600; }
.place a:hover strong { text-decoration: underline; text-decoration-color: var(--isik); text-underline-offset: 3px; }
.venue .go { flex: none; font-size: 0.88rem; text-decoration: underline; text-underline-offset: 3px; }
.venue .go:hover { color: var(--bilet); }

.tickets { margin-top: 34px; }
.tickets h2, .nearby h2 { font-family: var(--display); font-stretch: 82%; font-weight: 800; font-size: clamp(1.4rem, 3vw, 1.9rem); letter-spacing: -0.02em; margin-bottom: 14px; }
.gone { color: var(--soluk); }

/* Each session is a ticket: the date on the stub, the sellers on the body, a perforation between. */
.cal { grid-column: 2; display: inline-flex; align-items: center; gap: 6px; padding: 8px 18px 10px; font-size: 0.84rem; font-weight: 600; color: rgb(27 22 51 / 0.72); border-top: 1px solid rgb(27 22 51 / 0.12); }
.cal:hover { color: var(--murekkep); text-decoration: underline; text-underline-offset: 3px; }
.doubt { background: #b3402f !important; color: var(--bilet) !important; }
.series { background: var(--gece-3) !important; color: var(--soluk) !important; }
.doubtful { text-decoration: line-through; opacity: 0.6; }
.fine { margin-top: 10px; max-width: 62ch; font-size: 0.84rem; color: var(--soluk); }
.history, .about { margin-top: 34px; }
.history h2, .about h2 { font-family: var(--display); font-stretch: 82%; font-weight: 800; font-size: clamp(1.25rem, 2.6vw, 1.6rem); letter-spacing: -0.02em; margin-bottom: 12px; }
.history ul { list-style: none; margin: 0; padding: 0; }
.history li { display: flex; justify-content: space-between; gap: 16px; padding: 9px 0; border-top: 1px solid var(--gece-3); }
.history small { flex: none; color: var(--soluk); }
.text { max-width: 66ch; white-space: pre-line; line-height: 1.6; color: #ddd5ee; }
.text.clamp { display: -webkit-box; -webkit-line-clamp: 6; -webkit-box-orient: vertical; overflow: hidden; }
.read { margin-top: 8px; color: var(--isik); font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
.ticket { display: grid; grid-template-columns: 104px minmax(0, 1fr); background: var(--bilet); color: var(--murekkep); border-radius: 14px; margin-bottom: 12px; overflow: hidden; }
.date { grid-row: span 2; display: grid; align-content: center; justify-items: center; padding: 14px 8px; border-right: 2px dotted rgb(27 22 51 / 0.35); }
.date .d { font-family: var(--display); font-stretch: 78%; font-weight: 800; font-size: 2.3rem; line-height: 0.95; }
.date .m { font-weight: 600; font-size: 0.9rem; }
.date .w { margin-top: 4px; font-size: 0.8rem; opacity: 0.72; white-space: nowrap; }
.offers { list-style: none; margin: 0; padding: 4px 0; }
.offers li + li { border-top: 1px solid rgb(27 22 51 / 0.12); }
.offer { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 14px; min-height: 54px; padding: 8px 14px 8px 18px; }
.seller { font-weight: 700; }
.seller small { margin-left: 8px; padding: 2px 7px; border-radius: 6px; background: var(--murekkep); color: var(--isik); font-size: 0.7rem; font-weight: 700; vertical-align: 2px; }
.price { font-family: var(--display); font-stretch: 85%; font-weight: 750; font-size: 1.1rem; text-align: right; }
.buy { display: inline-flex; align-items: center; gap: 6px; min-height: 38px; padding: 0 14px; border-radius: 999px; background: var(--murekkep); color: var(--bilet); font-weight: 600; font-size: 0.9rem; transition: background 0.18s, color 0.18s; }
.offer:hover .buy { background: var(--isik); color: var(--murekkep); }
.offer.sold .price { color: #b3402f; }
.offer.sold .buy { background: none; border: 1px solid rgb(27 22 51 / 0.35); color: var(--murekkep); }

.all { margin-top: 4px; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 22px; }
.save[aria-pressed='true'] :deep(svg) { color: #c8402f; }

.nearby { padding-top: clamp(48px, 8vw, 96px); }
.every { margin-top: 18px; }
.every a { color: var(--isik); font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }

@media (max-width: 860px) {
  .layout { grid-template-columns: minmax(0, 1fr); }
  .art { position: static; width: min(62vw, 300px); }
  .offer { grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; padding-left: 14px; }
  .price { grid-column: 1; grid-row: 2; text-align: left; font-size: 1rem; }
  .buy { grid-column: 2; grid-row: 1 / span 2; }
  .ticket { grid-template-columns: 82px minmax(0, 1fr); }
  .date .d { font-size: 1.9rem; }
}
</style>
