<script setup lang="ts">
const { data } = await useFetch('/api/venues')
const site = useRuntimeConfig().public.siteUrl
// The city with the most venues first.
const groups = computed(() => [...Map.groupBy(data.value ?? [], v => v.city)].sort((a, b) => b[1].length - a[1].length)
  .map(([name, venues]) => ({ name, links: venues.map(v => ({ to: `/mekan/${v.slug}`, label: v.name, count: v.events })) })))
useSeo(() => ({ title: 'Konser ve etkinlik mekanları – tekgişe', description: `Türkiye'de yaklaşan etkinliği olan ${(data.value?.length ?? 0).toLocaleString('tr-TR')} konser salonu, tiyatro ve sahne, şehir şehir.`, path: '/mekanlar', schema: [breadcrumbs(site, [['Mekanlar', '/mekanlar']])] }))
</script>

<template>
  <Directory title="Mekanlar" lead="Yaklaşan etkinliği olan salonlar ve sahneler. Yanlarındaki sayı, satıştaki etkinlik sayısı." :groups="groups" />
</template>
