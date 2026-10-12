<script setup lang="ts">
const route = useRoute()
const slug = String(route.params.slug)
const { data, error } = await useFetch<{ venue: { slug: string, name: string, city: string | null, lat: number | null, lon: number | null, events: number } }>(`/api/venues/${slug}`)
if (error.value || !data.value) throw createError({ statusCode: 404, statusMessage: 'Bu mekanda yaklaşan etkinlik yok', fatal: true })

const venue = computed(() => data.value!.venue)
useHead({ title: () => `${venue.value.name} – tekgişe` })
</script>

<template>
  <EntityPage kind="Mekan" :name="venue.name" :filter="{ mekan: venue.slug }" :link="`/mekan/${venue.slug}`" hide-city>
    <template #facts>
      <NuxtLink v-if="venue.city" :to="{ path: '/', query: { sehir: venue.city } }" class="chip city"><Icon name="ph:map-pin-fill" />{{ venue.city }}</NuxtLink>
      <a class="chip" :href="mapsUrl(venue.name, venue.city)" target="_blank" rel="noopener"><Icon name="ph:map-trifold-fill" />Google Haritalar'da aç</a>
      <span>{{ venue.events }} etkinlik</span>
    </template>
  </EntityPage>
</template>

<style scoped>
.city { background: var(--isik); border-color: var(--isik); color: var(--murekkep); font-weight: 700; }
</style>
