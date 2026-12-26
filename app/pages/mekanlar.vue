<script setup lang="ts">
import { fold } from '../../core/text.ts'

const { data, error } = await useFetch('/api/venues')
if (error.value) throw createError({ statusCode: error.value.statusCode ?? 503, fatal: true })
const site = useRuntimeConfig().public.siteUrl
const SHOWN = 12
const all = computed(() => data.value ?? [])
const text = ref('')
const words = computed(() => fold(text.value).split(/\s+/).filter(Boolean))
// The city with the most venues first, and in each the venues with the most on.
const cities = computed(() => [...Map.groupBy(all.value.filter(v => { const name = fold(`${v.name} ${v.city}`); return words.value.every(w => name.includes(w)) }), v => v.city)]
  .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'tr'))
  .map(([name, venues]) => {
    const sorted = venues.toSorted((a, b) => b.events - a.events || a.name.localeCompare(b.name, 'tr'))
    return { name, id: fold(name).replace(/[^a-z0-9]+/g, '-'), count: venues.length, parts: words.value.length ? [sorted] : [sorted.slice(0, SHOWN), sorted.slice(SHOWN)] }
  }))
const found = computed(() => cities.value.reduce((n, c) => n + c.count, 0))
useSeo(() => ({ title: 'Konser ve etkinlik mekanları – tekgişe', description: `Türkiye'de yaklaşan etkinliği olan ${all.value.length.toLocaleString('tr-TR')} konser salonu, tiyatro ve sahne, şehir şehir.`, path: '/mekanlar', schema: [breadcrumbs(site, [['Mekanlar', '/mekanlar']])] }))
</script>

<template>
  <main class="wrap page">
    <h1>Mekanlar</h1>
    <p class="lead">Yaklaşan etkinliği olan {{ all.length.toLocaleString('tr-TR') }} salon ve sahne. Sayılar satıştaki etkinlikleri gösterir.</p>
    <ListSearch v-model="text" label="Mekan ya da şehir ara" />
    <nav v-if="!words.length" class="rail jump" aria-label="Şehre git">
      <a v-for="c in cities" :key="c.id" :href="`#${c.id}`" class="chip small">{{ c.name }} <span class="count">{{ c.count }}</span></a>
    </nav>
    <p v-else class="found" role="status">{{ found ? `${found.toLocaleString('tr-TR')} mekan bulundu.` : 'Bu adla bir mekan yok. Daha kısa bir ad dene.' }}</p>

    <section v-for="c in cities" :id="c.id" :key="c.id" class="city">
      <header>
        <h2>{{ c.name }}</h2>
        <NuxtLink v-if="c.name !== 'Diğer'" :to="landingPath(c.name, null)" :prefetch="false">Tüm etkinlikler</NuxtLink>
      </header>
      <div>
        <component :is="i ? 'details' : 'div'" v-for="(part, i) in c.parts.filter(p => p.length)" :key="i">
          <summary v-if="i">{{ part.length }} mekan daha</summary>
          <ul><li v-for="v in part" :key="v.slug"><NuxtLink :to="`/mekan/${v.slug}`" :prefetch="false"><span>{{ v.name }}</span><span class="n tabular" :aria-label="`${v.events} etkinlik`">{{ v.events }}</span></NuxtLink></li></ul>
        </component>
      </div>
    </section>
  </main>
</template>

<style scoped>
.page { padding-top: clamp(28px, 6vw, 72px); min-height: 70vh; }
h1 { font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: clamp(2.5rem, 8vw, 6rem); line-height: 0.98; letter-spacing: -0.025em; }
.lead { margin: 14px 0 22px; max-width: 62ch; color: var(--soluk); }
.jump { margin-top: 14px; }
.found { margin-top: 16px; color: var(--soluk); }
.city { display: grid; grid-template-columns: minmax(180px, 1fr) 3fr; gap: 12px clamp(24px, 5vw, 72px); margin-top: clamp(40px, 6vw, 72px); scroll-margin-top: calc(84px + var(--safe-top)); }
header { position: sticky; top: calc(84px + var(--safe-top)); align-self: start; }
h2 { font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: clamp(1.7rem, 3.6vw, 2.8rem); line-height: 1; letter-spacing: -0.02em; overflow-wrap: anywhere; }
header a { display: inline-flex; align-items: center; min-height: 36px; color: var(--isik); font-size: 0.92rem; text-decoration: underline; text-underline-offset: 3px; }
ul { display: grid; grid-template-columns: 1fr 1fr; column-gap: clamp(20px, 3vw, 44px); margin: 0; padding: 0; list-style: none; }
li a { display: flex; align-items: center; justify-content: space-between; gap: 16px; height: 100%; min-height: 48px; padding: 8px 0; border-bottom: 1px solid var(--gece-3); }
li a:hover { color: var(--isik); border-color: var(--isik); }
li span { min-width: 0; overflow-wrap: anywhere; }
.n { flex: none; color: var(--soluk); }
summary { width: max-content; margin-top: 14px; min-height: 40px; display: flex; align-items: center; color: var(--isik); font-weight: 600; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; list-style: none; }
summary::-webkit-details-marker { display: none; }
details[open] summary { color: var(--soluk); }
@media (max-width: 760px) {
  .city { grid-template-columns: 1fr; }
  header { position: static; display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 16px; }
  ul { grid-template-columns: 1fr; }
}
</style>
