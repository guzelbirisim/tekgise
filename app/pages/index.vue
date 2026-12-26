<script setup lang="ts">
import type { CardEvent } from '~/components/EventCard.vue'

interface Facet { value: string | null, count: number }
interface Result { total: number, listed: number, pages: number, items: CardEvent[], corrected?: string, facets: { cities: Facet[], cats: Facet[], subs: Facet[], sellers: Facet[], sides: Facet[], districts: Facet[] } }
interface Home { popular: CardEvent[], weekend: { range: { from: string, to: string }, items: CardEvent[] }, cheaper: CardEvent[], fresh: CardEvent[], ongoing: CardEvent[] }

const route = useRoute()
const f = useFilters()

// A bare visit opens on the cities picked last time.
if (!Object.keys(route.query).length && f.myCities.value?.length)
  await navigateTo({ path: '/', query: { sehir: f.myCities.value.join(',') } }, { replace: true })

// Lazy: moving to this page never waits for the data; skeletons stand in until it arrives.
const { data, status } = useLazyAsyncData<Result>('events', () => $fetch('/api/events', { query: f.apiQuery.value }), { watch: [f.apiQuery] })

// With nothing chosen but cities, the page opens on shelves instead of one long list.
const browsing = computed(() => {
  const s = f.state.value
  return pageOf(route.query) === 1 && !s.q && !s.cats.length && !f.range.value && !f.activeCount.value && !s.side && !s.districts.length && s.sort === 'tarih' && !s.map && !s.onlyOngoing
})
const homeQuery = computed(() => ({ sehir: f.state.value.cities.join(',') || undefined }))
const { data: home, status: homeStatus } = useLazyFetch<Home>('/api/home', { query: homeQuery })
const cityQuery = computed(() => (f.state.value.cities.length ? { sehir: f.state.value.cities.join(',') } : {}))

const first = computed(() => pageOf(route.query))
const { items, last, pages, loading: loadingMore, more: loadMore } = useMorePages<CardEvent>(data, f.apiQuery, first)
const total = computed(() => data.value?.total ?? 0)
const facets = computed(() => data.value?.facets ?? { cities: [], cats: [], subs: [], sellers: [], sides: [], districts: [] })
// The list by popularity shows a tour once; its other stops are a search for its name under the same filters.
const othersTo = (e: CardEvent) => ({ path: '/', query: { ...route.query, sirala: undefined, sayfa: undefined, q: e.actName ?? e.title } })
const byDate = computed(() => f.state.value.sort === 'tarih')

const days = computed(() => {
  const groups: { day: string, events: CardEvent[] }[] = []
  for (const e of items.value) {
    const day = e.nextStart.slice(0, 10)
    if (groups.at(-1)?.day === day) groups.at(-1)!.events.push(e)
    else groups.push({ day, events: [e] })
  }
  return groups
})

const catCount = computed(() => new Map(facets.value.cats.map(c => [c.value!, c.count])))
const catChips = computed(() => CATEGORY_LIST.filter(c => catCount.value.get(c.id) || f.state.value.cats.includes(c.id)))
const onlyCat = computed(() => (f.state.value.cats.length === 1 ? categoryOf(f.state.value.cats[0]!) : null))
const subChips = computed(() => {
  if (!onlyCat.value) return []
  const counts = new Map(facets.value.subs.map(s => [s.value!, s.count]))
  return Object.entries(onlyCat.value.subs)
    .map(([id, label]) => ({ id, label, count: counts.get(`${onlyCat.value!.id}/${id}`) ?? 0 }))
    .filter(s => s.count || f.state.value.subs.includes(s.id))
})

const strip = computed(() => Array.from({ length: 14 }, (_, i) => addDays(todayIso(), i)))
const pickedDay = computed(() => (f.range.value && !f.state.value.preset && f.range.value.from === f.range.value.to ? f.range.value.from : null))

const moreOpen = ref(false)
const mobile = useIsMobile()
const sheet = useFilterSheet()
// Everything the phone sheet holds, so its button can show one number.
const sheetCount = computed(() => {
  const s = f.state.value
  return f.activeCount.value + s.cities.length + s.cats.length + s.subs.length + s.districts.length + (s.side ? 1 : 0) + (f.range.value ? 1 : 0) + (s.sort !== 'tarih' ? 1 : 0)
})

const active = computed(() => {
  const s = f.state.value
  const out: { label: string, remove: () => void }[] = []
  if (s.q) out.push({ label: `"${s.q}"`, remove: () => f.setQ('') })
  for (const id of s.sellers) out.push({ label: SELLER_NAMES[id] ?? id, remove: () => f.toggleSeller(id) })
  if (s.priceMax != null) out.push({ label: `${lira(s.priceMax)} altı`, remove: () => f.patch({ fiyat: undefined }) })
  if (s.multi) out.push({ label: 'Birden fazla satıcıda', remove: () => f.patch({ coklu: undefined }) })
  if (s.showSoldOut) out.push({ label: 'Tükenenler dahil', remove: () => f.patch({ tukenen: undefined }) })
  if (s.saving) out.push({ label: 'Satıcılar arasında fiyat farkı', remove: () => f.patch({ ucuz: undefined }) })
  if (route.query.surekli === '1') out.push({ label: 'Yalnızca her gün açık yerler', remove: () => f.patch({ surekli: undefined }) })
  if (s.allOngoing) out.push({ label: 'Her gün açık yerler dahil', remove: () => f.patch({ surekli: undefined }) })
  return out
})
const alarmLabel = computed(() => {
  const s = f.state.value
  const where = placeText(s)
  const what = s.cats.length ? joinNames(s.cats.map(id => categoryOf(id).label.toLocaleLowerCase('tr'))) : 'her şey'
  return [s.q ? `"${s.q}"` : '', where, what].filter(Boolean).join(' ')
})
const alarmLink = computed(() => {
  const q = new URLSearchParams(alertQueryOf(route.query)).toString()
  return q ? `/?${q}` : '/'
})
// Filters you settle on are remembered and offered again next time.
const saved = useSavedFilters()
const filterLabel = computed(() => {
  const preset = PRESETS.find(p => p.id === f.state.value.preset)?.label
  return [preset, alarmLabel.value].filter(Boolean).join(' ')
})
const currentLink = computed(() => saved.linkOf(route.query))
const earlier = computed(() => saved.items.value.filter(s => s.to !== currentLink.value))
if (import.meta.client) watch(() => route.query, q => saved.note(q, filterLabel.value), { immediate: true })

const anyFilter = computed(() => active.value.length || f.state.value.cats.length || f.range.value || f.state.value.side || f.state.value.districts.length)

// When the results change, the new cards are dealt onto the wall.
const wall = ref<HTMLElement>()
watch(() => data.value?.items, async () => {
  if (!import.meta.client || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  await nextTick()
  const cards = [...(wall.value?.querySelectorAll('.card') ?? [])].slice(0, 18)
  cards.forEach((card, i) => card.animate([{ transform: 'translateY(22px) rotate(-1.2deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 500, delay: i * 28, easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)', fill: 'backwards' }))
})

// The front page and those of one city and/or one category are for search engines; searches and other filters are not.
const landing = computed(() => landingOf(route.query))
const siteUrl = useRuntimeConfig().public.siteUrl
useSeo(() => {
  if (f.state.value.q) return { title: `${f.state.value.q} – tekgişe` }
  const l = landing.value
  const nth = first.value > 1 ? `, sayfa ${first.value}` : ''
  if (l && (l.city || l.cat || l.when)) {
    const name = landingName(l.city, l.cat, l.when), path = landingPath(l.city, l.cat, l.when)
    return {
      title: `${name} ve biletleri${nth} – tekgişe`,
      description: `${name}: ${l.when ? '' : 'yaklaşan '}${total.value.toLocaleString('tr-TR')} etkinliğin tarihleri, mekanları ve bilet fiyatları. Biletix, Bubilet, Passo, Biletinial ve diğer satıcılar tek yerde.`,
      // A page with next to nothing on it only disappoints whoever finds it.
      path: withPage(path, first.value), index: total.value >= 3 && first.value <= pages.value,
      schema: [breadcrumbs(siteUrl, l.city && (l.cat || l.when) ? [[landingName(l.city, null), landingPath(l.city, null)], [name, path]] : [[name, path]])],
    }
  }
  return { title: `Konser, tiyatro ve etkinlik bilet fiyatları${nth} – tekgişe`, description: "Türkiye'deki konser, tiyatro, stand-up, spor ve festival biletleri tek yerde. Biletix, Bubilet, Passo, Biletinial ve diğer satıcıların fiyatlarını karşılaştır.", path: withPage('/', first.value), index: !!l && first.value <= pages.value, schema: [siteSchema(siteUrl)] }
})
</script>

<template>
  <main class="wrap">
    <section class="hero">
      <SentenceFilter :cities="facets.cities" :cats="facets.cats" :subs="facets.subs" :sides="facets.sides" :districts="facets.districts" :total="total" />
    </section>

    <div v-if="earlier.length" class="rail earlier" :class="{ filtered: !browsing }" aria-label="Daha önce kullandığın filtreler">
      <span class="earlier-title"><Icon name="ph:clock-counter-clockwise-bold" />Son filtrelerin</span>
      <span v-for="s in earlier" :key="s.to" class="chip small past">
        <NuxtLink :to="s.to">{{ s.label }}</NuxtLink>
        <button :aria-label="`${s.label} filtresini unut`" @click="saved.remove(s.to)"><Icon name="ph:x-bold" /></button>
      </span>
    </div>

    <div class="controls">
      <div class="rail" role="group" aria-label="Kategoriler">
        <button v-for="c in catChips" :key="c.id" class="chip" :aria-pressed="f.state.value.cats.includes(c.id)" @click="f.toggleCat(c.id)">
          <Icon :name="c.icon" class="cat-ico" :style="{ '--hue': c.hue }" />
          {{ c.label }}
          <span class="count">{{ catCount.get(c.id) ?? 0 }}</span>
        </button>
      </div>

      <div v-if="subChips.length" class="rail subs" role="group" :aria-label="`${onlyCat!.label} türleri`">
        <button v-for="s in subChips" :key="s.id" class="chip small" :aria-pressed="f.state.value.subs.includes(s.id)" @click="f.toggleSub(s.id)">
          {{ s.label }} <span class="count">{{ s.count }}</span>
        </button>
      </div>

      <div v-if="f.istanbulOnly.value && facets.sides.length" class="rail subs" role="group" aria-label="İstanbul'da nerede">
        <button v-for="s in facets.sides" :key="s.value!" class="chip small" :aria-pressed="f.state.value.side === s.value" @click="f.setSide(s.value!)">
          {{ s.value }} yakası <span class="count">{{ s.count }}</span>
        </button>
        <button v-for="d in facets.districts" :key="d.value!" class="chip small" :aria-pressed="f.state.value.districts.includes(d.value!)" @click="f.toggleDistrict(d.value!)">
          {{ d.value }} <span class="count">{{ d.count }}</span>
        </button>
      </div>

      <div class="rail strip" role="group" aria-label="Gün seç">
        <button v-for="d in strip" :key="d" class="day" :class="{ weekend: weekday(d) >= 6 }" :aria-pressed="pickedDay === d" @click="pickedDay === d ? f.clearDates() : f.setRange(d)">
          <span class="wd">{{ d === strip[0] ? 'Bugün' : weekdayShort(d) }}</span>
          <span class="num tabular">{{ dayNumber(d) }}</span>
        </button>
      </div>
    </div>

    <div class="toolbar">
      <p class="total" aria-live="polite">
        <strong class="tabular">{{ total.toLocaleString('tr-TR') }}</strong> etkinlik
      </p>
      <div v-if="active.length || anyFilter" class="rail applied">
        <button v-for="a in active" :key="a.label" class="chip small is-on" @click="a.remove()">{{ a.label }}<Icon name="ph:x-bold" /></button>
        <button v-if="anyFilter" class="reset" @click="f.clearAll()">Temizle</button>
      </div>
      <div class="tools" :class="{ alone: !(active.length || anyFilter) }">
        <FollowButton compact :label="alarmLabel" :query="route.query" :link="alarmLink" />
        <button class="chip small" :aria-label="f.state.value.map ? 'Liste' : 'Harita'" :aria-pressed="f.state.value.map" @click="f.patch({ gorunum: f.state.value.map ? undefined : 'harita' })">
          <Icon :name="f.state.value.map ? 'ph:list-bold' : 'ph:map-trifold-bold'" /><span class="tool-label">{{ f.state.value.map ? 'Liste' : 'Harita' }}</span>
        </button>
        <div class="more">
          <button class="chip small filters" :aria-expanded="mobile ? sheet.open.value : moreOpen" @click="mobile ? sheet.show('when') : (moreOpen = !moreOpen)">
            <Icon name="ph:sliders-horizontal-bold" /> Filtreler
            <span v-if="mobile ? sheetCount : f.activeCount.value" class="dot tabular">{{ mobile ? sheetCount : f.activeCount.value }}</span>
          </button>
          <FilterPanel v-if="!mobile" title="Filtreler" :open="moreOpen" align="right" :done="`${total.toLocaleString('tr-TR')} etkinliği göster`" @close="moreOpen = false">
            <h3 class="sect">En fazla ne kadar?</h3>
            <PickMore part="price" :sellers="facets.sellers" />
            <h3 class="sect">Satıcı</h3>
            <PickMore part="sellers" :sellers="facets.sellers" />
            <h3 class="sect">Diğer</h3>
            <PickMore part="options" :sellers="facets.sellers" />
          </FilterPanel>
        </div>
        <label class="chip small sort">
          <Icon name="ph:arrows-down-up-bold" />
          <select :value="f.state.value.sort" aria-label="Sırala" @change="f.patch({ sirala: ($event.target as HTMLSelectElement).value === 'tarih' ? undefined : ($event.target as HTMLSelectElement).value })">
            <option value="tarih">Tarihe göre</option>
            <option value="populer">Popüler olanlar</option>
            <option value="fiyat">En ucuz önce</option>
            <option value="yeni">Yeni eklenenler</option>
          </select>
        </label>
      </div>
    </div>

    <SkeletonGrid v-if="browsing && !home && homeStatus === 'pending'" :count="5" heading />
    <template v-if="browsing && home">
      <Shelf title="Öne çıkanlar" note="Çok bakılan ve çok yerde satılan etkinlikler" :events="home.popular" :to="{ path: '/', query: { ...cityQuery, sirala: 'populer' } }" />
      <Shelf title="Bu hafta sonu" :note="rangeLabel(home.weekend.range.from, home.weekend.range.to)" :events="home.weekend.items" :to="{ path: '/', query: { ...cityQuery, zaman: 'hafta-sonu' } }" />
      <Shelf title="Aynı bilet, farklı fiyat" note="Satıcılar arasında fiyatı en çok değişenler" :events="home.cheaper" :to="{ path: '/', query: { ...cityQuery, ucuz: '1' } }" />
      <Shelf title="Yeni eklenenler" note="Son üç günde satışa çıkanlar" :events="home.fresh" :to="{ path: '/', query: { ...cityQuery, sirala: 'yeni' } }" />
      <Shelf title="Her gün açık" note="Müze, sergi ve tema parkları" :events="home.ongoing" :to="{ path: '/', query: { ...cityQuery, surekli: '1' } }" />
      <h2 class="all-title">Gün gün tüm etkinlikler</h2>
    </template>

    <p v-if="data?.corrected" class="corrected" role="status">
      "{{ f.state.value.q }}" için sonuç yok. <strong>"{{ data.corrected }}"</strong> sonuçları gösteriliyor.
      <button @click="f.setQ(data.corrected)">Aramayı düzelt</button>
    </p>

    <MapView v-if="f.state.value.map" :query="f.apiQuery.value" />
    <div v-else ref="wall" class="wall" :class="{ busy: status === 'pending' }">
      <template v-if="byDate">
        <section v-for="(g, d) in days" :key="g.day" class="day-group">
          <h2 class="day-title">{{ dayLabel(g.day) }}<small v-if="dayLabel(g.day) !== dayLabel(g.day, false)">{{ dayLabel(g.day, false) }}</small></h2>
          <div class="grid"><EventCard v-for="(e, i) in g.events" :key="e.id" :event="e" :eager="!browsing && !d && i < 4" /></div>
        </section>
      </template>
      <div v-else class="grid flat"><EventCard v-for="(e, i) in items" :key="e.id" :event="e" :eager="i < 4" show-day :others-to="othersTo(e)" /></div>

      <SkeletonGrid v-if="!items.length && status === 'pending'" heading />

      <div v-if="!items.length && status !== 'pending'" class="nothing">
        <h2>{{ first > 1 ? 'Liste burada bitiyor.' : 'Bu aramaya uyan etkinlik yok.' }}</h2>
        <p>Tarihi genişletmeyi, bir şehir daha eklemeyi ya da filtreleri kaldırmayı dene.</p>
        <button class="chip is-on" @click="f.clearAll()">Filtreleri temizle</button>
      </div>

      <Pager :first="first" :last="last" :pages="pages" :left="(data?.listed ?? total) - (first - 1) * 60 - items.length" :loading="loadingMore" @more="loadMore" />
    </div>
    <LandingLinks v-if="landing" :city="landing.city" :cat="landing.cat" :when="landing.when" :cities="facets.cities" :cats="facets.cats" />
    <MobileFilters :facets="facets" :total="total" />
  </main>
</template>

<style scoped>
.hero { padding-block: clamp(28px, 6vw, 72px) clamp(22px, 3.4vw, 40px); }
/* Animate the words, not their wrappers: a transformed wrapper would trap the fixed-position sheet inside it. */
.hero :deep(.part > .slot) { animation: rise 0.7s var(--ease) backwards; }
.hero :deep(.part:nth-child(2) > .slot) { animation-delay: 0.07s; }
.hero :deep(.part:nth-child(3) > .slot) { animation-delay: 0.14s; }
/* Visible from the first frame: a headline that fades in counts as not yet loaded. */
@keyframes rise { from { transform: translateY(0.35em) rotate(1.5deg); } }

.earlier { align-items: center; margin-bottom: 14px; }
.earlier-title { flex: none; display: inline-flex; align-items: center; gap: 6px; font-size: 0.84rem; color: var(--soluk); }
.past { padding-right: 4px; gap: 2px; border-style: dashed; }
.past a { display: inline-flex; align-items: center; min-height: 36px; }
.past button { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; color: var(--soluk); font-size: 0.72rem; }
.past button:hover { background: var(--gece-3); color: var(--bilet); }
.controls { display: grid; gap: 10px; }
.cat-ico { font-size: 1.15rem; color: hsl(var(--hue) 85% 68%); }
.chip[aria-pressed='true'] .cat-ico { color: hsl(var(--hue) 70% 32%); }
.chip.small { min-height: 36px; padding: 0 12px; font-size: 0.88rem; }

.strip { gap: 6px; margin-top: 4px; }
.day {
  flex: none;
  display: grid;
  justify-items: center;
  gap: 1px;
  width: 54px;
  padding: 7px 0 8px;
  border-radius: 12px;
  border: 1px solid transparent;
  color: var(--soluk);
  transition: background 0.18s var(--ease), color 0.18s var(--ease);
}
.day:first-child { width: 62px; }
.day .wd { font-size: 0.74rem; font-weight: 500; }
.day .num { font-family: var(--display); font-stretch: 85%; font-weight: 700; font-size: 1.3rem; line-height: 1; color: var(--bilet); }
.day.weekend .wd { color: var(--isik); }
.day:hover { background: var(--gece-2); }
.day[aria-pressed='true'] { background: var(--bilet); }
.day[aria-pressed='true'] .wd, .day[aria-pressed='true'] .num { color: var(--murekkep); }

.toolbar {
  position: sticky;
  top: calc(64px + var(--safe-top));
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 14px;
  margin: 18px calc(var(--gutter) * -1) 0;
  padding: 10px var(--gutter);
  background: rgb(23 19 43 / 0.9);
  backdrop-filter: blur(12px);
  border-block: 1px solid rgb(51 43 92 / 0.6);
}
.total { flex: none; color: var(--soluk); font-size: 0.94rem; }
.total strong { font-family: var(--display); font-stretch: 85%; font-size: 1.2rem; color: var(--bilet); }
.applied { flex: 1; min-width: 0; margin: 0; padding: 0; align-items: center; }
.reset { flex: none; min-height: 36px; padding: 0 6px; color: var(--soluk); font-size: 0.88rem; text-decoration: underline; text-underline-offset: 3px; }
.reset:hover { color: var(--bilet); }
.tools { flex: none; display: flex; gap: 8px; }
.tools.alone { margin-left: auto; }
.more { position: relative; }
.dot { min-width: 20px; padding: 0 5px; border-radius: 999px; background: var(--isik); color: var(--murekkep); font-size: 0.74rem; font-weight: 700; text-align: center; }
.sort { position: relative; padding-right: 6px; }
.sort select { appearance: none; background: none; border: 0; outline: 0; padding-right: 4px; cursor: pointer; }
.sort select option { background: var(--gece-2); color: var(--bilet); }

.sect { margin: 14px 0 10px; font-size: 0.84rem; font-weight: 600; color: var(--soluk); }
.sect:first-child { margin-top: 0; }
.wall { transition: opacity 0.2s; min-height: 50vh; }
.wall.busy { opacity: 0.55; }
.day-group { padding-top: clamp(26px, 4vw, 44px); }
.day-title {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 16px;
  font-family: var(--display);
  font-stretch: 80%;
  font-weight: 800;
  font-size: clamp(1.5rem, 3.4vw, 2.3rem);
  letter-spacing: -0.02em;
  line-height: 1.05;
}
.day-title small { font-family: var(--body); font-size: 0.9rem; font-weight: 500; letter-spacing: 0; color: var(--soluk); }
.flat { padding-top: 28px; }

.nothing { display: grid; justify-items: start; gap: 12px; padding-block: 64px; max-width: 46ch; }
.nothing h2 { font-family: var(--display); font-stretch: 82%; font-weight: 800; font-size: clamp(1.6rem, 4vw, 2.4rem); line-height: 1.05; }
.nothing p { color: var(--soluk); }

@media (max-width: 720px) {
  .hero { padding-block: 22px 16px; }
  /* On a phone the finer choices live in the filter sheet; the page keeps one row of categories and the days. */
  .controls .subs { display: none; }
  .earlier.filtered { display: none; }
  .toolbar { top: calc(58px + var(--safe-top)); flex-wrap: wrap; gap: 8px; margin-top: 12px; padding-block: 8px; }
  .total { margin-right: auto; }
  .total strong { font-size: 1.1rem; }
  .tools, .tools.alone { margin-left: 0; gap: 6px; }
  .sort { display: none; }
  .tool-label { display: none; }
  .tools :deep(.follow .label) { display: none; }
  .tools .chip.small, .tools :deep(.follow) { min-height: 40px; padding: 0 12px; }
  .filters { background: var(--bilet); border-color: var(--bilet); color: var(--murekkep); font-weight: 700; }
  .filters .dot { background: var(--murekkep); color: var(--bilet); }
  .applied { order: 3; flex-basis: 100%; margin-inline: calc(var(--gutter) * -1); padding-inline: var(--gutter); }
  .day-group { padding-top: 24px; }
}
</style>
