<script setup lang="ts">
import { fold } from '../../core/text.ts'

const route = useRoute()
const router = useRouter()
const { data, error } = await useFetch('/api/artists')
if (error.value) throw createError({ statusCode: error.value.statusCode ?? 503, fatal: true })
const all = computed(() => data.value ?? [])

// The kind is in the address, so going back from an artist returns to the same list.
const kinds = computed(() => {
  const counts = Map.groupBy(all.value, a => a.cat)
  return CATEGORY_LIST.filter(c => c.id !== 'diger' && (counts.get(c.id)?.length ?? 0) >= 5).map(c => ({ ...c, count: counts.get(c.id)!.length }))
})
const kind = computed(() => kinds.value.find(k => k.id === route.query.kategori)?.id ?? null)
const pick = (id: string | null) => router.replace({ query: { kategori: id ?? undefined } })
const { data: top } = await useFetch('/api/artists/top', { query: { kategori: kind } })

const SHOWN = 16
const text = ref('')
const words = computed(() => fold(text.value).split(/\s+/).filter(Boolean))
const letter = (name: string) => { const c = name.charAt(0).toLocaleUpperCase('tr'); return /\p{L}/u.test(c) ? c : '0–9' }
// Names that start with a digit come last.
const letters = computed(() => [...Map.groupBy(all.value.filter(a => (!kind.value || a.cat === kind.value) && words.value.every(w => fold(a.name).includes(w)))
  .sort((a, b) => a.name.localeCompare(b.name, 'tr')), a => letter(a.name))]
  .sort((a, b) => Number(a[0] === '0–9') - Number(b[0] === '0–9'))
  .map(([name, artists]) => ({ name, id: name === '0–9' ? '0-9' : name, count: artists.length, parts: words.value.length ? [artists] : [artists.slice(0, SHOWN), artists.slice(SHOWN)].filter(p => p.length) })))
const found = computed(() => letters.value.reduce((n, l) => n + l.count, 0))

const site = useRuntimeConfig().public.siteUrl
useSeo(() => ({ title: 'Sanatçılar ve etkinlikleri – tekgişe', description: `Yaklaşan konseri, gösterisi ya da oyunu olan ${all.value.length.toLocaleString('tr-TR')} sanatçı ve biletleri.`, path: '/sanatcilar', schema: [breadcrumbs(site, [['Sanatçılar', '/sanatcilar']])] }))
</script>

<template>
  <main class="wrap page">
    <h1>Sanatçılar</h1>
    <p class="lead">Yaklaşan etkinliği olan {{ all.length.toLocaleString('tr-TR') }} sanatçı ve topluluk.</p>
    <ListSearch v-model="text" label="Sanatçı ara" />
    <div class="rail kinds" role="group" aria-label="Türe göre süz">
      <button type="button" class="chip" :aria-pressed="!kind" @click="pick(null)">Hepsi</button>
      <button v-for="k in kinds" :key="k.id" type="button" class="chip" :aria-pressed="kind === k.id" @click="pick(kind === k.id ? null : k.id)">
        <Icon :name="k.icon" />{{ k.label }} <span class="count">{{ k.count }}</span>
      </button>
    </div>

    <section v-if="!words.length && top?.length" class="top">
      <h2>Öne çıkanlar</h2>
      <ul class="grid cards">
        <li v-for="(a, i) in top" :key="a.slug">
          <NuxtLink :to="`/sanatci/${a.slug}`" class="card">
            <Poster :src="a.image" :cat="a.next.cat" :alt="a.name" :eager="i < 4" />
            <strong>{{ a.name }}</strong>
            <span>{{ dayShort(a.next.startsAt) }}<template v-if="a.next.city">, {{ a.next.city }}</template></span>
            <span v-if="a.events > 1" class="more">+{{ a.events - 1 }} etkinlik</span>
          </NuxtLink>
        </li>
      </ul>
    </section>

    <header class="az">
      <h2>{{ words.length ? 'Arama sonucu' : "A'dan Z'ye" }}</h2>
      <p v-if="words.length" role="status">{{ found ? `${found.toLocaleString('tr-TR')} sanatçı bulundu.` : 'Bu adla bir sanatçı yok. Adın bir bölümünü dene.' }}</p>
      <nav v-else class="rail jump" aria-label="Harfe git"><a v-for="l in letters" :key="l.id" :href="`#harf-${l.id}`">{{ l.name }}</a></nav>
    </header>
    <section v-for="l in letters" :id="`harf-${l.id}`" :key="l.id" class="letter">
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
h2 { font-family: var(--display); font-stretch: 80%; font-weight: 800; font-size: clamp(1.4rem, 3vw, 2rem); letter-spacing: -0.02em; line-height: 1.05; }
ul { margin: 0; padding: 0; list-style: none; }
.kinds { margin-top: 14px; }

.top { margin-top: clamp(32px, 5vw, 54px); }
.cards { grid-template-columns: repeat(6, minmax(0, 1fr)); margin-top: 16px; }
.card { display: grid; gap: 2px; }
.card strong { margin-top: 10px; font-family: var(--display); font-stretch: 84%; font-weight: 750; font-size: 1.16rem; line-height: 1.12; letter-spacing: -0.01em; text-wrap: balance; }
.card span { font-size: 0.88rem; color: var(--soluk); }
.card .more { color: var(--isik); font-weight: 600; }
.card:hover strong { text-decoration: underline; text-decoration-color: var(--isik); text-underline-offset: 3px; }

.az { margin-top: clamp(44px, 7vw, 80px); color: var(--soluk); }
.az h2 { color: var(--bilet); }
.az p { margin-top: 8px; }
.jump { gap: 0; margin-top: 10px; }
.jump a { flex: none; display: grid; place-items: center; min-width: 40px; height: 44px; padding: 0 6px; font-family: var(--display); font-weight: 700; font-size: 1.1rem; }
.jump a:hover { color: var(--isik); }
.letter { display: grid; grid-template-columns: 90px 1fr; margin-top: 30px; scroll-margin-top: calc(84px + var(--safe-top)); }
h3 { position: sticky; top: calc(84px + var(--safe-top)); align-self: start; font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: 2.6rem; line-height: 1; }
.letter ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); column-gap: clamp(20px, 3vw, 44px); }
.letter li a { display: flex; align-items: center; justify-content: space-between; gap: 16px; height: 100%; min-height: 46px; padding: 8px 0; border-bottom: 1px solid var(--gece-3); }
.letter li a:hover { color: var(--isik); border-color: var(--isik); }
.letter li span { min-width: 0; overflow-wrap: anywhere; }
.n { flex: none; color: var(--soluk); }
summary { width: max-content; max-width: 100%; margin-top: 12px; min-height: 40px; display: flex; align-items: center; color: var(--isik); font-weight: 600; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; list-style: none; }
summary::-webkit-details-marker { display: none; }
details[open] summary { color: var(--soluk); }
@media (max-width: 1000px) { .cards { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
@media (max-width: 640px) { .cards { grid-template-columns: repeat(2, minmax(0, 1fr)); } .letter { grid-template-columns: 46px 1fr; } h3 { font-size: 1.8rem; padding-top: 8px; } }
</style>
