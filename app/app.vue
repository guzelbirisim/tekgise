<script setup lang="ts">
import display from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2?url'
import body from '@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2?url'

useHead({ link: [display, body].map(href => ({ rel: 'preload', as: 'font', type: 'font/woff2', href, crossorigin: '' })) })

const { data: meta } = await useFetch<{ refreshedAt: string | null, builtAt: string | null }>('/api/meta', { pick: ['refreshedAt', 'builtAt'] })
const updated = computed(() => {
  const at = meta.value?.refreshedAt ?? meta.value?.builtAt
  return at ? new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }).format(new Date(at)) : null
})

const install = useInstall()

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
  <footer class="wrap foot">
    <p>tekgişe bilet satmaz. Her etkinlik, biletini satan sitenin kendi sayfasına bağlanır; fiyat ve yer durumu için o sayfa esastır.</p>
    <p class="line">
      <span v-if="updated">Son güncelleme {{ updated }}. Her sabah 05:00'te yenilenir.</span>
      <NuxtLink to="/mekanlar">Mekanlar</NuxtLink>
      <NuxtLink to="/sanatcilar">Sanatçılar</NuxtLink>
      <NuxtLink to="/cihazlar">Cihazlar</NuxtLink>
      <NuxtLink to="/durum">Durum</NuxtLink>
      <NuxtLink to="/duzeltmeler">Düzeltmeler</NuxtLink>
      <button v-if="install.offer.value" type="button" class="install" @click="install.install()">Uygulama olarak yükle</button>
    </p>
    <p v-if="install.ios.value && !install.standalone.value" class="line">iPhone'da Paylaş menüsünden "Ana Ekrana Ekle" ile tekgişe'yi uygulama olarak kullanabilirsin.</p>
  </footer>
  <PushOffer />
  <Transition name="offline">
    <p v-if="offline" class="offline" role="status"><Icon name="ph:wifi-slash-bold" /> Çevrimdışısın. Son görülen hali gösteriliyor; fiyatlar güncel olmayabilir.</p>
  </Transition>
</template>

<style scoped>
.foot { padding-block: 56px calc(40px + env(safe-area-inset-bottom)); color: var(--soluk); font-size: 0.86rem; }
.foot p { max-width: 62ch; }
.line { display: flex; flex-wrap: wrap; gap: 6px 18px; margin-top: 10px; }
.line a, .line .install { text-decoration: underline; text-underline-offset: 3px; }
.line a:hover, .line .install:hover { color: var(--bilet); }
.install { color: var(--isik); font-size: inherit; }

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
