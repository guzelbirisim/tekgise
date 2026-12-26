<script setup lang="ts">
const route = useRoute()
const slug = String(route.params.slug)
const request = useLazyFetch<{ artist: { slug: string, name: string, image: string | null, events: number }, cities: { value: string, count: number }[], similar: { slug: string, name: string }[], next: { id: string, title: string, city: string | null, venue: string | null, startsAt: string } | null, price: number | null, sellers: string[], past: { title: string, city: string | null, venue: string | null, startsAt: string }[] }>(`/api/artists/${slug}`)
const { data, error, status, refresh } = request
useMissing(request)
useInterest('artist', () => data.value?.artist.slug)

const site = useRuntimeConfig().public.siteUrl
const page = computed(() => pageOf(route.query))
const artist = computed(() => data.value?.artist)
useSeo(() => (artist.value
  ? {
      title: `${artist.value.name} biletleri ve etkinlikleri${page.value > 1 ? `, sayfa ${page.value}` : ''} – tekgişe`,
      description: artist.value.events
        ? `${artist.value.name}: yaklaşan ${artist.value.events} etkinlik${data.value!.next ? `, ilki ${dayShort(data.value!.next.startsAt)}${data.value!.next.city ? ` ${data.value!.next.city}` : ''}` : ''}. Tüm satıcılardaki bilet fiyatları${data.value!.price ? `, ${lira(data.value!.price)}'den başlayan` : ''}.`
        : `${artist.value.name}: geçmiş etkinlikleri. Yeni bir tarih satışa çıkınca haber almak için alarm kur.`,
      path: withPage(`/sanatci/${artist.value.slug}`, page.value), index: page.value === 1 || (page.value - 1) * 60 < artist.value.events, image: artist.value.image, schema: [breadcrumbs(site, [[artist.value.name, `/sanatci/${artist.value.slug}`]])] }
  : { title: error.value ? 'Bu sanatçı listede yok – tekgişe' : 'tekgişe' }))
</script>

<template>
  <main v-if="!artist && status === 'pending'" class="wrap waiting" aria-busy="true">
    <div class="bone title" />
    <SkeletonGrid heading />
  </main>
  <TornTicket v-else-if="unreachable(error)" stub="Yok" title="Bağlantı yok" text="Bu sayfa daha önce açılmadığı için çevrimdışı gösterilemiyor.">
    <button type="button" class="chip is-on" @click="refresh()">Tekrar dene</button>
  </TornTicket>
  <TornTicket v-else-if="!artist" stub="404" title="Bu sanatçı listede yok" text="Yaklaşan etkinliği kalmamış ya da adresi yanlış yazılmış olabilir.">
    <NuxtLink to="/sanatcilar" class="chip is-on">Tüm sanatçılar</NuxtLink>
    <NuxtLink to="/" class="chip">Tüm etkinlikler</NuxtLink>
  </TornTicket>
  <EntityPage v-else kind="Sanatçı" :name="artist.name" :filter="{ sanatci: artist.slug }" :link="`/sanatci/${artist.slug}`" :image="artist.image" :next="data!.next" :price="data!.price" :sellers="data!.sellers" :past="data!.past">
    <template #facts>
      <span v-if="artist.events">{{ artist.events }} etkinlik, {{ data!.cities.length }} şehir</span>
    </template>
    <template #after>
      <nav v-if="data!.similar.length" class="similar" aria-label="Benzer sanatçılar">
        <h2>Benzer sanatçılar</h2>
        <NuxtLink v-for="a in data!.similar" :key="a.slug" :to="`/sanatci/${a.slug}`" class="chip">{{ a.name }}</NuxtLink>
      </nav>
    </template>
  </EntityPage>
</template>

<style scoped>
.similar { display: flex; flex-wrap: wrap; gap: 8px; padding-top: clamp(40px, 6vw, 72px); }
.similar h2 { flex-basis: 100%; margin-bottom: 4px; font-family: var(--display); font-stretch: 82%; font-weight: 800; font-size: 1.4rem; }
.waiting { padding-top: clamp(28px, 6vw, 72px); min-height: 70vh; display: grid; align-content: start; justify-items: start; gap: 18px; }
.waiting .title { width: min(520px, 80%); height: clamp(48px, 9vw, 92px); border-radius: 14px; }
.waiting :deep(.skeleton) { width: 100%; }
</style>
