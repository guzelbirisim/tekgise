<script setup lang="ts">
const route = useRoute()
const slug = String(route.params.slug)
const { data, error } = await useFetch<{ artist: { slug: string, name: string, image: string | null, events: number }, cities: { value: string, count: number }[] }>(`/api/artists/${slug}`)
if (error.value || !data.value) throw createError({ statusCode: 404, statusMessage: 'Bu sanatçının yaklaşan etkinliği yok', fatal: true })

const artist = computed(() => data.value!.artist)
useHead({ title: () => `${artist.value.name} – tekgişe` })
</script>

<template>
  <EntityPage kind="Sanatçı" :name="artist.name" :filter="{ sanatci: artist.slug }" :link="`/sanatci/${artist.slug}`" :image="artist.image">
    <template #facts>
      <span>{{ artist.events }} etkinlik, {{ data!.cities.length }} şehir</span>
    </template>
  </EntityPage>
</template>
