<script setup lang="ts">
import { fold } from '../../core/text.ts'

const route = useRoute()
const router = useRouter()
const { data, error } = await useFetch('/api/venues')
if (error.value) throw createError({ statusCode: error.value.statusCode ?? 503, fatal: true })
const all = computed(() => data.value ?? [])

// The city with the most venues first. The chosen one is in the address, so going back from a venue returns to the same list.
const towns = computed(() => [...Map.groupBy(all.value, v => v.city)].map(([name, venues]) => ({ name, count: venues.length })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'tr')))
const town = computed(() => towns.value.find(t => t.name === route.query.sehir)?.name ?? null)
const pick = (name: string | null) => router.replace({ query: { sehir: name ?? undefined } })
const { data: top } = await useFetch('/api/venues/top', { query: { sehir: town } })

const SHOWN = 6
const text = ref('')
const words = computed(() => fold(text.value).split(/\s+/).filter(Boolean))
const cities = computed(() => {
  const groups = Map.groupBy(all.value.filter(v => (!town.value || v.city === town.value) && words.value.every(w => fold(`${v.name} ${v.city}`).includes(w))), v => v.city)
  return towns.value.filter(t => groups.has(t.name)).map(({ name }) => {
    const sorted = groups.get(name)!.toSorted((a, b) => b.events - a.events || a.name.localeCompare(b.name, 'tr'))
    return { name, count: sorted.length, parts: words.value.length || town.value ? [sorted] : [sorted.slice(0, SHOWN), sorted.slice(SHOWN)].filter(p => p.length) }
  })
})
const found = computed(() => cities.value.reduce((n, c) => n + c.count, 0))

const site = useRuntimeConfig().public.siteUrl
useSeo(() => ({ title: 'Konser ve etkinlik mekanları – tekgişe', description: `Türkiye'de yaklaşan etkinliği olan ${all.value.length.toLocaleString('tr-TR')} konser salonu, tiyatro ve sahne, şehir şehir.`, path: '/mekanlar', schema: [breadcrumbs(site, [['Mekanlar', '/mekanlar']])] }))
</script>

<template>
  <main class="wrap page">
    <h1>Mekanlar</h1>
    <p class="lead">Yaklaşan etkinliği olan {{ all.length.toLocaleString('tr-TR') }} salon ve sahne, {{ towns.length }} şehirde.</p>
    <ListSearch v-model="text" label="Mekan ya da şehir ara" />
    <div class="rail towns" role="group" aria-label="Şehre göre süz">
      <button type="button" class="chip" :aria-pressed="!town" @click="pick(null)">Tüm şehirler</button>
      <button v-for="t in towns" :key="t.name" type="button" class="chip" :aria-pressed="town === t.name" @click="pick(town === t.name ? null : t.name)">{{ t.name }} <span class="count">{{ t.count }}</span></button>
    </div>
    <p v-if="words.length" class="found" role="status">{{ found ? `${found.toLocaleString('tr-TR')} mekan bulundu.` : 'Bu adla bir mekan yok. Daha kısa bir ad dene.' }}</p>

    <section v-if="!words.length && top?.length" class="top">
      <h2>{{ town && town !== 'Diğer' ? `${locative(town)} öne çıkanlar` : 'Öne çıkanlar' }}</h2>
      <ul class="cards">
        <li v-for="v in top" :key="v.slug">
          <NuxtLink :to="`/mekan/${v.slug}`" class="card">
            <Poster :src="v.next.image" :cat="v.next.cat" :alt="v.next.title" sizes="110px" class="thumb" />
            <span class="info">
              <strong>{{ v.name }}</strong>
              <span class="sub">{{ [town ? null : v.city, `${v.events} etkinlik`].filter(Boolean).join(', ') }}</span>
              <span class="next"><b>{{ dayShort(v.next.startsAt) }}</b> {{ v.next.title }}</span>
            </span>
          </NuxtLink>
        </li>
      </ul>
    </section>

    <section v-for="c in cities" :key="c.name" class="city">
      <header>
        <h2>{{ town ? 'Tüm mekanlar' : c.name }}</h2>
        <NuxtLink v-if="c.name !== 'Diğer'" :to="landingPath(c.name, null)" :prefetch="false">{{ c.name }} etkinlikleri</NuxtLink>
      </header>
      <div>
        <component :is="i ? 'details' : 'div'" v-for="(part, i) in c.parts" :key="i">
          <summary v-if="i">{{ part.length }} mekan daha</summary>
          <ul class="rows"><li v-for="v in part" :key="v.slug"><NuxtLink :to="`/mekan/${v.slug}`" :prefetch="false"><span>{{ v.name }}</span><span class="n tabular" :aria-label="`${v.events} etkinlik`">{{ v.events }}</span></NuxtLink></li></ul>
        </component>
      </div>
    </section>
  </main>
</template>

<style scoped>
.page { padding-top: clamp(28px, 6vw, 72px); min-height: 70vh; }
h1 { font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: clamp(2.5rem, 8vw, 6rem); line-height: 0.98; letter-spacing: -0.025em; }
.lead { margin: 14px 0 22px; max-width: 62ch; color: var(--soluk); }
h2 { font-family: var(--display); font-stretch: 80%; font-weight: 800; font-size: clamp(1.4rem, 3vw, 2rem); letter-spacing: -0.02em; line-height: 1.05; overflow-wrap: anywhere; }
ul { margin: 0; padding: 0; list-style: none; }
.towns { margin-top: 14px; }
.found { margin-top: 16px; color: var(--soluk); }

.top { margin-top: clamp(32px, 5vw, 54px); }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 22px clamp(18px, 2.6vw, 36px); margin-top: 18px; }
.card { display: grid; grid-template-columns: 104px 1fr; gap: 16px; align-items: center; }
.thumb { border-radius: 10px; }
.info { display: grid; gap: 3px; min-width: 0; }
.card strong { font-family: var(--display); font-stretch: 84%; font-weight: 750; font-size: 1.22rem; line-height: 1.12; letter-spacing: -0.01em; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.sub { color: var(--soluk); font-size: 0.88rem; }
.next { margin-top: 5px; font-size: 0.92rem; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.next b { color: var(--isik); font-weight: 600; }
.card:hover strong { text-decoration: underline; text-decoration-color: var(--isik); text-underline-offset: 3px; }

.city { display: grid; grid-template-columns: minmax(180px, 1fr) 3fr; gap: 12px clamp(24px, 5vw, 72px); margin-top: clamp(40px, 6vw, 68px); }
header { position: sticky; top: calc(84px + var(--safe-top)); align-self: start; }
header a { display: inline-flex; align-items: center; min-height: 36px; color: var(--isik); font-size: 0.92rem; text-decoration: underline; text-underline-offset: 3px; }
.rows { display: grid; grid-template-columns: 1fr 1fr; column-gap: clamp(20px, 3vw, 44px); }
.rows a { display: flex; align-items: center; justify-content: space-between; gap: 16px; height: 100%; min-height: 48px; padding: 8px 0; border-bottom: 1px solid var(--gece-3); }
.rows a:hover { color: var(--isik); border-color: var(--isik); }
.rows span { min-width: 0; overflow-wrap: anywhere; }
.n { flex: none; color: var(--soluk); }
summary { width: max-content; margin-top: 14px; min-height: 40px; display: flex; align-items: center; color: var(--isik); font-weight: 600; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; list-style: none; }
summary::-webkit-details-marker { display: none; }
details[open] summary { color: var(--soluk); }
@media (max-width: 760px) {
  .city { grid-template-columns: 1fr; }
  header { position: static; display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 16px; }
  .rows { grid-template-columns: 1fr; }
}
</style>
