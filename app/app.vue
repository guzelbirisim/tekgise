<script setup lang="ts">
import display from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2?url'
import body from '@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2?url'

useHead({ link: [display, body].map(href => ({ rel: 'preload', as: 'font', type: 'font/woff2', href, crossorigin: '' })) })

const { data: meta } = await useFetch<{ refreshedAt: string | null, builtAt: string | null }>('/api/meta', { pick: ['refreshedAt', 'builtAt'] })
const updated = computed(() => {
  const at = meta.value?.refreshedAt ?? meta.value?.builtAt
  return at ? new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }).format(new Date(at)) : null
})

// Without a connection the service worker answers with what was last seen; say so, so stale prices are not taken as current.
const offline = ref(false)
onMounted(() => {
  const update = () => { offline.value = !navigator.onLine }
  update()
  window.addEventListener('online', update)
  window.addEventListener('offline', update)
})
</script>

<template>
  <NuxtLoadingIndicator color="var(--isik)" :height="3" :throttle="80" />
  <AppHeader />
  <NuxtPage />
  <SiteFooter :updated="updated" />
  <PushOffer />
  <Transition name="offline">
    <p v-if="offline" class="offline" role="status"><Icon name="ph:wifi-slash-bold" /> Çevrimdışısın. Son görülen hali gösteriliyor; fiyatlar güncel olmayabilir.</p>
  </Transition>
</template>

<style scoped>
.offline {
  position: fixed;
  z-index: 70;
  left: 50%;
  bottom: calc(16px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  width: max-content;
  max-width: calc(100% - 2 * var(--gutter));
  padding: 10px 16px;
  border-radius: 999px;
  background: var(--bilet);
  color: var(--murekkep);
  font-size: 0.88rem;
  font-weight: 500;
  box-shadow: 0 12px 36px rgb(8 5 24 / 0.55);
}
.offline :deep(svg) { flex: none; }
.offline-enter-active, .offline-leave-active { transition: opacity 0.2s var(--ease), transform 0.2s var(--ease); }
.offline-enter-from, .offline-leave-to { opacity: 0; transform: translate(-50%, 8px); }
</style>
