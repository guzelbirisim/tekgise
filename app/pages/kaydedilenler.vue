<script setup lang="ts">
import type { CardEvent } from '~/components/EventCard.vue'

interface Change { id: string, title: string, kind: string, old: string, new: string, at: string }

const favorites = useFavorites()
const me = useMe()
const events = ref<CardEvent[]>([])
const changes = ref<Change[]>([])
const ready = ref(false)

// The saved list belongs to this browser's profile, so the page fills in on the client.
watch([favorites.ids, favorites.loaded], async ([ids, loaded]) => {
  if (!loaded) return
  events.value = ids.length ? (await $fetch<{ items: CardEvent[] }>('/api/events', { query: { ids: ids.join(','), surekli: 'hepsi' } })).items : []
  changes.value = ids.length ? await $fetch<Change[]>('/api/favorites/changes') : []
  ready.value = true
}, { immediate: true })

const feed = computed(() => (me.me.value && import.meta.client ? `${location.origin}/takvim/kaydedilenler/${me.me.value.code}.ics` : ''))
const copied = ref(false)
async function copyFeed() {
  await navigator.clipboard.writeText(feed.value)
  copied.value = true
  setTimeout(() => { copied.value = false }, 2000)
}

useSeo(() => ({ title: 'Kaydedilenler – tekgişe' }))
</script>

<template>
  <main class="wrap page">
    <h1>Kaydedilenler</h1>

    <section v-if="changes.length" class="changes" aria-label="Kaydettiklerinde değişenler">
      <h2>Son iki haftada değişenler</h2>
      <ul>
        <li v-for="c in changes" :key="c.id + c.at + c.kind">
          <NuxtLink :to="`/e/${c.id}`"><strong>{{ c.title }}</strong></NuxtLink>
          <span :class="c.kind">{{ changeText(c) }}</span>
          <small>{{ ago(c.at) }}</small>
        </li>
      </ul>
    </section>

    <PushToggle v-if="events.length" />

    <SkeletonGrid v-if="!ready" :count="5" />
    <div v-if="events.length" class="grid"><EventCard v-for="e in events" :key="e.id" :event="e" show-day /></div>
    <div v-else-if="ready" class="nothing">
      <p>Henüz bir şey kaydetmedin. Bir afişin köşesindeki kalbe dokununca burada birikir; fiyatı düşerse ya da tükenirse de burada görürsün.</p>
      <NuxtLink to="/" class="chip is-on">Etkinliklere göz at</NuxtLink>
    </div>

    <section v-if="events.length && feed" class="feed">
      <h2>Takviminde görmek için</h2>
      <p>Bu adresi takvim uygulamana abonelik olarak ekle; kaydettiklerin kendiliğinden güncellenir.</p>
      <div class="copy"><code>{{ feed }}</code><button class="chip small" @click="copyFeed">{{ copied ? 'Kopyalandı' : 'Adresi kopyala' }}</button></div>
    </section>
    <p class="devices">Telefonunda da aynı listeyi görmek için <NuxtLink to="/cihazlar">cihazlarını bağla</NuxtLink>.</p>
  </main>
</template>

<style scoped>
.page { padding-top: clamp(28px, 6vw, 64px); min-height: 60vh; }
h1 { font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: clamp(2.4rem, 7vw, 5rem); line-height: 1; letter-spacing: -0.025em; margin-bottom: clamp(22px, 4vw, 40px); }
h2 { font-family: var(--display); font-stretch: 82%; font-weight: 800; font-size: clamp(1.2rem, 2.6vw, 1.6rem); letter-spacing: -0.02em; margin-bottom: 10px; }
.changes { margin-bottom: 34px; }
.changes ul { list-style: none; margin: 0; padding: 0; }
.changes li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; padding: 10px 0; border-top: 1px solid var(--gece-3); }
.changes a:hover { text-decoration: underline; text-decoration-color: var(--isik); text-underline-offset: 3px; }
.changes .price_drop, .changes .back { color: #8be0a4; }
.changes .sold_out { color: var(--tukendi); }
.changes small { margin-left: auto; color: var(--soluk); }
.nothing { display: grid; justify-items: start; gap: 16px; max-width: 48ch; color: var(--soluk); }
.feed { margin-top: 48px; max-width: 70ch; color: var(--soluk); }
.copy { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 12px; }
code { flex: 1; min-width: 0; padding: 10px 12px; border-radius: 10px; background: var(--gece-2); border: 1px solid var(--gece-3); color: var(--bilet); font-size: 0.84rem; overflow-wrap: anywhere; }
.chip.small { min-height: 38px; padding: 0 14px; font-size: 0.88rem; }
.devices { margin-top: 28px; color: var(--soluk); font-size: 0.9rem; }
.devices a { color: var(--isik); text-decoration: underline; text-underline-offset: 3px; }
</style>
