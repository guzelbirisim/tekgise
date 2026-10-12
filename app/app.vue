<script setup lang="ts">
const { data: meta } = await useFetch<{ refreshedAt: string | null, builtAt: string | null }>('/api/meta', { pick: ['refreshedAt', 'builtAt'] })
const updated = computed(() => {
  const at = meta.value?.refreshedAt ?? meta.value?.builtAt
  return at ? new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }).format(new Date(at)) : null
})
</script>

<template>
  <NuxtLoadingIndicator color="var(--isik)" :height="3" :throttle="80" />
  <AppHeader />
  <NuxtPage />
  <footer class="wrap foot">
    <p>tekgişe bilet satmaz. Her etkinlik, biletini satan sitenin kendi sayfasına bağlanır; fiyat ve yer durumu için o sayfa esastır.</p>
    <p class="line">
      <span v-if="updated">Son güncelleme {{ updated }}. Her sabah 05:00'te yenilenir.</span>
      <NuxtLink to="/cihazlar">Cihazlar</NuxtLink>
      <NuxtLink to="/durum">Durum</NuxtLink>
      <NuxtLink to="/duzeltmeler">Düzeltmeler</NuxtLink>
    </p>
  </footer>
</template>

<style scoped>
.foot { padding-block: 56px 40px; color: var(--soluk); font-size: 0.86rem; }
.foot p { max-width: 62ch; }
.line { display: flex; flex-wrap: wrap; gap: 6px 18px; margin-top: 10px; }
.line a { text-decoration: underline; text-underline-offset: 3px; }
.line a:hover { color: var(--bilet); }
</style>
