<script setup lang="ts">
const route = useRoute()
const slug = String(route.params.slug)
const request = useLazyFetch<{ venue: { slug: string, name: string, city: string | null, lat: number | null, lon: number | null, events: number } }>(`/api/venues/${slug}`)
const { data, error, status, refresh } = request
useMissing(request)

const site = useRuntimeConfig().public.siteUrl
const venue = computed(() => data.value?.venue)
useSeo(() => (venue.value
  ? { title: `${venue.value.name}${venue.value.city && !venue.value.name.toLocaleLowerCase('tr').includes(venue.value.city.toLocaleLowerCase('tr')) ? ` ${venue.value.city}` : ''} etkinlikleri ve biletleri – tekgişe`, description: `${venue.value.name}${venue.value.city ? `, ${venue.value.city}` : ''}: yaklaşan ${venue.value.events} etkinlik, tarihleri ve tüm satıcılardaki bilet fiyatları.`, path: `/mekan/${venue.value.slug}`, schema: [breadcrumbs(site, [...(venue.value.city ? [[landingName(venue.value.city, null), landingPath(venue.value.city, null)] as [string, string]] : []), [venue.value.name, `/mekan/${venue.value.slug}`]])] }
  : { title: 'tekgişe' }))
</script>

<template>
  <main v-if="!venue && status === 'pending'" class="wrap waiting" aria-busy="true">
    <div class="bone title" />
    <SkeletonGrid heading />
  </main>
  <main v-else-if="unreachable(error)" class="wrap waiting">
    <h1>Bağlantı yok.</h1>
    <p>Bu sayfa daha önce açılmadığı için çevrimdışı gösterilemiyor.</p>
    <button type="button" class="chip is-on" @click="refresh()">Tekrar dene</button>
  </main>
  <main v-else-if="!venue" class="wrap waiting">
    <h1>Bu mekanda yaklaşan etkinlik yok.</h1>
    <NuxtLink to="/" class="chip is-on">Etkinliklere dön</NuxtLink>
  </main>
  <EntityPage v-else kind="Mekan" :name="venue.name" :filter="{ mekan: venue.slug }" :link="`/mekan/${venue.slug}`" hide-city>
    <template #facts>
      <NuxtLink v-if="venue.city" :to="{ path: '/', query: { sehir: venue.city } }" class="chip city"><Icon name="ph:map-pin-fill" />{{ venue.city }}</NuxtLink>
      <a class="chip" :href="mapsUrl(venue.name, venue.city)" target="_blank" rel="noopener"><Icon name="ph:map-trifold-fill" />Google Haritalar'da aç</a>
      <span>{{ venue.events }} etkinlik</span>
    </template>
  </EntityPage>
</template>

<style scoped>
.waiting { padding-top: clamp(28px, 6vw, 72px); min-height: 70vh; display: grid; align-content: start; justify-items: start; gap: 18px; }
.waiting .title { width: min(520px, 80%); height: clamp(48px, 9vw, 92px); border-radius: 14px; }
.waiting h1 { font-family: var(--display); font-stretch: 78%; font-weight: 800; font-size: clamp(1.8rem, 5vw, 3rem); line-height: 1.05; }
.waiting p { color: var(--soluk); }
.waiting :deep(.skeleton) { width: 100%; }
.city { background: var(--isik); border-color: var(--isik); color: var(--murekkep); font-weight: 700; }
</style>
