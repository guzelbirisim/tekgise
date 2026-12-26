<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const missing = computed(() => props.error.statusCode === 404)
const offline = computed(() => unreachable(props.error) && import.meta.client && !navigator.onLine)
const words = computed(() => missing.value
  ? { stub: '404', title: 'Böyle bir sayfa yok', text: 'Adres yanlış yazılmış ya da sayfa kaldırılmış olabilir. Aradığın etkinliği yukarıdan arayabilirsin.' }
  : offline.value
    ? { stub: 'Yok', title: 'Bağlantı yok', text: 'İnternete yeniden bağlanınca bu sayfa açılır.' }
    : { stub: String(props.error.statusCode || 500), title: 'Bu sayfa şu an açılamıyor', text: 'Sorun sitede, sende değil. Birazdan yeniden dene; sürerse etkinlik listesinden devam et.' })
const retry = () => reloadNuxtApp({ force: true })
useSeo(() => ({ title: `${words.value.title} – tekgişe` }))
</script>

<template>
  <AppHeader />
  <TornTicket v-bind="words">
    <button v-if="!missing" type="button" class="chip is-on" @click="retry">Tekrar dene</button>
    <NuxtLink to="/" class="chip" :class="{ 'is-on': missing }">Tüm etkinlikler</NuxtLink>
    <NuxtLink :to="landingPath(null, null, 'hafta-sonu')" class="chip">Bu hafta sonu</NuxtLink>
    <NuxtLink to="/mekanlar" class="chip">Mekanlar</NuxtLink>
    <NuxtLink to="/sanatcilar" class="chip">Sanatçılar</NuxtLink>
  </TornTicket>
  <SiteFooter />
</template>
