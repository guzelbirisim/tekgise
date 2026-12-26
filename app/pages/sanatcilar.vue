<script setup lang="ts">
import { fold } from '../../core/text.ts'

const { data, error } = await useFetch('/api/artists')
if (error.value) throw createError({ statusCode: error.value.statusCode ?? 503, fatal: true })
const site = useRuntimeConfig().public.siteUrl
const all = computed(() => data.value ?? [])
const SHOWN = 16
const text = ref('')
const words = computed(() => fold(text.value).split(/\s+/).filter(Boolean))
// Sellers also name halls and organisers as performers; those stay in the list below but are not put forward.
const NO_ACT = /\b(sahne|sahnesi|muzesi|merkezi|turlari|etkinlikleri|festivali)\b/
const busiest = computed(() => all.value.filter(a => !NO_ACT.test(fold(a.name))).sort((a, b) => b.popularity - a.popularity || b.events - a.events || a.name.localeCompare(b.name, 'tr')).slice(0, 12))
const letter = (name: string) => { const c = name.charAt(0).toLocaleUpperCase('tr'); return /\p{L}/u.test(c) ? c : '0–9' }
const letters = computed(() => [...Map.groupBy(all.value.filter(a => { const name = fold(a.name); return words.value.every(w => name.includes(w)) }).sort((a, b) => a.name.localeCompare(b.name, 'tr')), a => letter(a.name))]
  .map(([name, artists]) => ({ name, count: artists.length, parts: words.value.length ? [artists] : [artists.slice(0, SHOWN), artists.slice(SHOWN)].filter(p => p.length) })))
const found = computed(() => letters.value.reduce((n, l) => n + l.count, 0))
useSeo(() => ({ title: 'Sanatçılar ve etkinlikleri – tekgişe', description: `Yaklaşan konseri, gösterisi ya da oyunu olan ${all.value.length.toLocaleString('tr-TR')} sanatçı ve biletleri.`, path: '/sanatcilar', schema: [breadcrumbs(site, [['Sanatçılar', '/sanatcilar']])] }))
</script>

<template>
  <main class="wrap page">
    <h1>Sanatçılar</h1>
    <p class="lead">Yaklaşan etkinliği olan {{ all.length.toLocaleString('tr-TR') }} sanatçı ve topluluk. Sayılar satıştaki etkinlikleri gösterir.</p>
    <ListSearch v-model="text" label="Sanatçı ara" />
    <nav v-if="!words.length" class="rail jump" aria-label="Harfe git">
      <a v-for="l in letters" :key="l.name" :href="`#harf-${l.name}`" class="chip small">{{ l.name }}</a>
    </nav>
    <p v-else class="found" role="status">{{ found ? `${found.toLocaleString('tr-TR')} sanatçı bulundu.` : 'Bu adla bir sanatçı yok. Adın bir bölümünü dene.' }}</p>

    <section v-if="!words.length && busiest.length" class="busiest">
      <h2>Öne çıkanlar</h2>
      <ul class="names"><li v-for="a in busiest" :key="a.slug"><NuxtLink :to="`/sanatci/${a.slug}`" :prefetch="false">{{ a.name }}</NuxtLink></li></ul>
    </section>

    <section v-for="l in letters" :id="`harf-${l.name}`" :key="l.name" class="letter">
      <h3>{{ l.name }}</h3>
      <div>
        <component :is="i ? 'details' : 'div'" v-for="(part, i) in l.parts" :key="i">
          <summary v-if="i">{{ l.name }} harfinde {{ part.length }} sanatçı daha</summary>
          <ul><li v-for="a in part" :key="a.slug"><NuxtLink :to="`/sanatci/${a.slug}`" :prefetch="false"><span>{{ a.name }}</span><span class="n tabular" :aria-label="`${a.events} etkinlik`">{{ a.events }}</span></NuxtLink></li></ul>
        </component>
      </div>
    </section>
  </main>
</template>

<style scoped>
.page { padding-top: clamp(28px, 6vw, 72px); min-height: 70vh; }
h1 { font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: clamp(2.5rem, 8vw, 6rem); line-height: 0.98; letter-spacing: -0.025em; }
.lead { margin: 14px 0 22px; max-width: 62ch; color: var(--soluk); }
.busiest { margin-top: clamp(36px, 5vw, 60px); }
h2 { margin-bottom: 12px; font-size: 1rem; font-weight: 600; color: var(--soluk); }
.names { display: flex; flex-wrap: wrap; gap: 6px clamp(18px, 2.6vw, 34px); font-family: var(--display); font-stretch: 78%; font-weight: 800; font-size: clamp(1.4rem, 2.9vw, 2.2rem); line-height: 1.2; letter-spacing: -0.02em; }
.names a:hover { color: var(--isik); }
.jump { margin-top: 14px; }
.jump .chip { justify-content: center; min-width: 40px; }
.found { margin-top: 16px; color: var(--soluk); }
.letter { display: grid; grid-template-columns: 90px 1fr; margin-top: 36px; scroll-margin-top: calc(84px + var(--safe-top)); }
h3 { position: sticky; top: calc(84px + var(--safe-top)); align-self: start; font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: 2.6rem; line-height: 1; }
ul { margin: 0; padding: 0; list-style: none; }
.letter ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); column-gap: clamp(20px, 3vw, 44px); }
.letter li a { display: flex; align-items: center; justify-content: space-between; gap: 16px; height: 100%; min-height: 46px; padding: 8px 0; border-bottom: 1px solid var(--gece-3); }
.letter li a:hover { color: var(--isik); border-color: var(--isik); }
.letter li span { min-width: 0; overflow-wrap: anywhere; }
.n { flex: none; color: var(--soluk); }
summary { width: max-content; max-width: 100%; margin-top: 12px; min-height: 40px; display: flex; align-items: center; color: var(--isik); font-weight: 600; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; list-style: none; }
summary::-webkit-details-marker { display: none; }
details[open] summary { color: var(--soluk); }
@media (max-width: 760px) { .letter { grid-template-columns: 46px 1fr; } h3 { font-size: 1.8rem; padding-top: 8px; } }
</style>
