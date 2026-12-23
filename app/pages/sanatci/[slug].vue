<script setup lang="ts">
const route = useRoute()
const slug = String(route.params.slug)
const request = useLazyFetch<{ artist: { slug: string, name: string, image: string | null, events: number }, cities: { value: string, count: number }[] }>(`/api/artists/${slug}`)
const { data, error, status, refresh } = request
useMissing(request)

const site = useRuntimeConfig().public.siteUrl
const artist = computed(() => data.value?.artist)
useSeo(() => (artist.value
  ? { title: `${artist.value.name} biletleri ve etkinlikleri – tekgişe`, description: `${artist.value.name}: yaklaşan ${artist.value.events} etkinlik, tarihleri ve tüm satıcılardaki bilet fiyatları.`, path: `/sanatci/${artist.value.slug}`, image: artist.value.image, schema: [breadcrumbs(site, [[artist.value.name, `/sanatci/${artist.value.slug}`]])] }
  : { title: 'tekgişe' }))
</script>

<template>
  <main v-if="!artist && status === 'pending'" class="wrap waiting" aria-busy="true">
    <div class="bone title" />
    <SkeletonGrid heading />
  </main>
  <main v-else-if="unreachable(error)" class="wrap waiting">
    <h1>Bağlantı yok.</h1>
    <p>Bu sayfa daha önce açılmadığı için çevrimdışı gösterilemiyor.</p>
    <button type="button" class="chip is-on" @click="refresh()">Tekrar dene</button>
  </main>
  <main v-else-if="!artist" class="wrap waiting">
    <h1>Bu sanatçının yaklaşan etkinliği yok.</h1>
    <NuxtLink to="/" class="chip is-on">Etkinliklere dön</NuxtLink>
  </main>
  <EntityPage v-else kind="Sanatçı" :name="artist.name" :filter="{ sanatci: artist.slug }" :link="`/sanatci/${artist.slug}`" :image="artist.image">
    <template #facts>
      <span>{{ artist.events }} etkinlik, {{ data!.cities.length }} şehir</span>
    </template>
  </EntityPage>
</template>

<style scoped>
.waiting { padding-top: clamp(28px, 6vw, 72px); min-height: 70vh; display: grid; align-content: start; justify-items: start; gap: 18px; }
.waiting .title { width: min(520px, 80%); height: clamp(48px, 9vw, 92px); border-radius: 14px; }
.waiting h1 { font-family: var(--display); font-stretch: 78%; font-weight: 800; font-size: clamp(1.8rem, 5vw, 3rem); line-height: 1.05; }
.waiting p { color: var(--soluk); }
.waiting :deep(.skeleton) { width: 100%; }
</style>
