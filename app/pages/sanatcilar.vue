<script setup lang="ts">
const { data } = await useFetch('/api/artists')
const site = useRuntimeConfig().public.siteUrl
const letter = (name: string) => { const c = name.charAt(0).toLocaleUpperCase('tr'); return /\p{L}/u.test(c) ? c : '0–9' }
const groups = computed(() => [...Map.groupBy([...(data.value ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'tr')), a => letter(a.name))]
  .map(([name, artists]) => ({ name, links: artists.map(a => ({ to: `/sanatci/${a.slug}`, label: a.name, count: a.events })) })))
useSeo(() => ({ title: 'Sanatçılar ve etkinlikleri – tekgişe', description: `Yaklaşan konseri, gösterisi ya da oyunu olan ${(data.value?.length ?? 0).toLocaleString('tr-TR')} sanatçı ve biletleri.`, path: '/sanatcilar', schema: [breadcrumbs(site, [['Sanatçılar', '/sanatcilar']])] }))
</script>

<template>
  <Directory title="Sanatçılar" lead="Yaklaşan etkinliği olan sanatçılar ve topluluklar. Yanlarındaki sayı, satıştaki etkinlik sayısı." :groups="groups" />
</template>
