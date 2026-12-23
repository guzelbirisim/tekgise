<script setup lang="ts">
// Shared layout for an artist and a venue: a headline, an alarm button, and every upcoming event.
import type { CardEvent } from '~/components/EventCard.vue'

const props = defineProps<{
  kind: string
  name: string
  /** API filter that selects this entity's events, e.g. { sanatci: 'duman' }. */
  filter: Record<string, string>
  link: string
  image?: string | null
  hideCity?: boolean
  next?: { id: string, title: string, city: string | null, venue: string | null, startsAt: string } | null
  price?: number | null
  sellers?: string[]
  past?: { title: string, city: string | null, venue: string | null, startsAt: string }[]
}>()

interface Facet { value: string | null, count: number }
const city = ref<string | null>(null)
const route = useRoute()
// Choosing a city makes another, shorter list, which starts at its beginning.
const first = computed(() => (city.value ? 1 : pageOf(route.query)))
const query = computed(() => ({ ...props.filter, sehir: city.value ?? undefined, tukenen: '1', sayfa: first.value > 1 ? first.value : undefined }))
const { data, status } = useLazyFetch<{ total: number, pages: number, items: CardEvent[], facets: { cities: Facet[] } }>('/api/events', { query })
const { items, last, pages, loading, more } = useMorePages<CardEvent>(data, query, first)

const months = computed(() => {
  const groups: { month: string, events: CardEvent[] }[] = []
  for (const e of items.value) {
    const month = e.nextStart.slice(0, 7)
    if (groups.at(-1)?.month === month) groups.at(-1)!.events.push(e)
    else groups.push({ month, events: [e] })
  }
  return groups
})
const monthTitle = (ym: string) => new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ym}-15T12:00:00Z`))

const placeOf = (e: { venue: string | null, city: string | null }) => [props.hideCity ? null : e.venue, e.venue && e.city && e.venue.includes(e.city) ? null : e.city].filter(Boolean).join(', ')
</script>

<template>
  <main class="page">
    <div v-if="image" class="glow" aria-hidden="true"><img :src="posterSrc(image, 320)" alt="" referrerpolicy="no-referrer"></div>
    <div class="wrap">
      <header class="head">
        <p class="kind">{{ kind }}</p>
        <h1>{{ name }}</h1>
        <div class="row">
          <slot name="facts" />
          <FollowButton :label="name" :query="filter" :link="link" />
          <ShareButton :title="`${name} etkinlikleri`" :path="link" />
        </div>
        <p v-if="next" class="outlook">
          Sıradaki etkinlik <NuxtLink :to="eventPath(next)">{{ next.title }}</NuxtLink>: {{ dayLabel(next.startsAt, false) }} {{ timeOf(next.startsAt) }}<template v-if="!hideCity && placeOf(next)">, {{ placeOf(next) }}</template>.
          <template v-if="price">Biletler {{ lira(price) }}'den başlıyor.</template>
          <template v-if="(sellers?.length ?? 0) > 1">{{ joinNames(sellers!.map(s => SELLER_NAMES[s] ?? s)) }} fiyatlarını burada karşılaştırabilirsin.</template>
        </p>
      </header>

      <div v-if="!hideCity && (data?.facets.cities.length ?? 0) > 1" class="rail cities" role="group" aria-label="Şehre göre süz">
        <button class="chip small" :aria-pressed="!city" @click="city = null">Tüm şehirler</button>
        <button v-for="c in data!.facets.cities" :key="c.value!" class="chip small" :aria-pressed="city === c.value" @click="city = city === c.value ? null : c.value">
          {{ c.value }} <span class="count">{{ c.count }}</span>
        </button>
      </div>

      <section v-for="(g, m) in months" :key="g.month" class="month">
        <h2>{{ monthTitle(g.month) }}</h2>
        <div class="grid"><EventCard v-for="(e, i) in g.events" :key="e.id" :event="e" :eager="!m && i < 4" show-day :hide-city="hideCity" /></div>
      </section>

      <Pager v-if="data" :first="first" :last="last" :pages="pages" :left="data.total - (first - 1) * 60 - items.length" :loading="loading" @more="more" />

      <SkeletonGrid v-if="!data && status === 'pending'" heading />

      <p v-if="data && !data.items.length" class="none">Şu an yaklaşan bir etkinlik görünmüyor. Alarm kurarsan yenisi eklenince haber veririz.</p>

      <section v-if="past?.length" class="past">
        <h2>Geçmiş etkinlikler</h2>
        <ul><li v-for="p in past" :key="p.startsAt + p.title"><strong>{{ p.title }}</strong><small>{{ [dayShort(p.startsAt) + ' ' + p.startsAt.slice(0, 4), placeOf(p)].filter(Boolean).join(' · ') }}</small></li></ul>
      </section>
      <slot name="after" />
    </div>
  </main>
</template>

<style scoped>
.page { position: relative; min-height: 70vh; }
.glow { position: absolute; inset: 0 0 auto; height: 460px; overflow: hidden; z-index: -1; -webkit-mask: linear-gradient(#000 10%, transparent); mask: linear-gradient(#000 10%, transparent); }
.glow img { width: 100%; height: 100%; object-fit: cover; filter: blur(80px) saturate(1.5) brightness(0.45); transform: scale(1.3); }

.head { padding-block: clamp(28px, 6vw, 72px) clamp(18px, 3vw, 30px); }
.kind { color: var(--isik); font-weight: 600; margin-bottom: 8px; }
h1 { font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: clamp(2.5rem, 8vw, 6rem); line-height: 0.98; letter-spacing: -0.025em; text-wrap: balance; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; margin-top: 20px; color: var(--soluk); }

.outlook { margin-top: 18px; max-width: 62ch; color: var(--soluk); line-height: 1.6; }
.outlook a { color: var(--bilet); text-decoration: underline; text-underline-offset: 3px; }
.past { padding-top: clamp(40px, 6vw, 72px); }
.past h2 { margin-bottom: 12px; font-family: var(--display); font-stretch: 82%; font-weight: 800; font-size: 1.4rem; }
.past ul { margin: 0; padding: 0; list-style: none; }
.past li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 16px; padding: 9px 0; border-top: 1px solid var(--gece-3); }
.past small { color: var(--soluk); }

.cities { margin-bottom: 4px; }
.chip.small { min-height: 36px; padding: 0 12px; font-size: 0.88rem; }

.month { padding-top: clamp(24px, 4vw, 40px); }
.month h2 { margin-bottom: 16px; font-family: var(--display); font-stretch: 80%; font-weight: 800; font-size: clamp(1.4rem, 3.2vw, 2.1rem); letter-spacing: -0.02em; text-transform: capitalize; }
.none { padding-block: 40px; max-width: 46ch; color: var(--soluk); }
</style>
