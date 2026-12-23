<script setup lang="ts">
import type { Recent } from '~/composables/useRecent'

interface Hints { events: any[], venues: any[], artists: any[] }

const route = useRoute()
const router = useRouter()
const favorites = useFavorites()
const alerts = useAlerts()
const recent = useRecent()
const mobile = useIsMobile()
const install = useInstall()

// The installed app has no browser back button, so the header carries one away from the home page.
const showBack = computed(() => install.standalone.value && route.path !== '/')
function back() {
  if (window.history.state?.back) router.back()
  else router.push('/')
}

// The count of new alert matches also shows on the home-screen icon, where the platform supports it.
onMounted(() => {
  if (!('setAppBadge' in navigator)) return
  watch(alerts.freshTotal, (n) => { (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {}) }, { immediate: true })
})

const text = ref(String(route.query.q ?? ''))
const focused = ref(false)
watch(() => route.query.q, (q) => { text.value = String(q ?? '') })

const empty: Hints = { events: [], venues: [], artists: [] }
const hints = ref<Hints>(empty)
let timer: ReturnType<typeof setTimeout> | undefined
watch(text, (v) => {
  clearTimeout(timer)
  if (v.trim().length < 2) { hints.value = empty; return }
  timer = setTimeout(async () => { hints.value = await $fetch<Hints>('/api/suggest', { query: { q: v } }) }, 160)
})

const typing = computed(() => text.value.trim().length >= 2)
const hasHints = computed(() => hints.value.events.length + hints.value.venues.length + hints.value.artists.length > 0)
const showRecent = computed(() => focused.value && !typing.value && recent.items.value.length > 0)
const showHints = computed(() => focused.value && typing.value && hasHints.value)

function close() {
  focused.value = false
  ;(document.activeElement as HTMLElement | null)?.blur()
}

function search(q = text.value) {
  const term = q.trim()
  close()
  if (term) recent.add({ label: term, to: `/?q=${encodeURIComponent(term)}`, kind: 'search' })
  router.push({ path: '/', query: { ...(route.path === '/' ? route.query : {}), q: term || undefined, sayfa: undefined } })
}
function open(r: Recent) {
  recent.add(r)
  close()
  router.push(r.to)
}
function clear() {
  text.value = ''
  if (route.query.q) search('')
}

const RECENT_ICON = { search: 'ph:clock-counter-clockwise-bold', artist: 'ph:user-sound-fill', venue: 'ph:map-pin-fill', event: 'ph:ticket-fill' }
</script>

<template>
  <header class="bar">
    <div class="wrap row">
      <button v-if="showBack" type="button" class="back" aria-label="Geri" @click="back"><Icon name="ph:caret-left-bold" /></button>
      <NuxtLink to="/" class="mark" aria-label="tekgişe ana sayfa"><Logo /></NuxtLink>

      <form class="search" role="search" @submit.prevent="search()">
        <Icon name="ph:magnifying-glass-bold" class="glass" />
        <input
          v-model="text" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false"
          :placeholder="mobile ? 'Etkinlik ara' : 'Sanatçı, oyun veya mekan ara'" aria-label="Etkinlik ara"
          @focus="focused = true" @blur="focused = false"
        >
        <button v-if="text" type="button" class="wipe" aria-label="Aramayı temizle" @mousedown.prevent @click="clear"><Icon name="ph:x-bold" /></button>

        <div v-if="showRecent" class="hints" @mousedown.prevent>
          <p class="group">Son aramalar <button type="button" class="forget" @click="recent.clear()">Temizle</button></p>
          <div v-for="r in recent.items.value" :key="r.to" class="hint-row">
            <button type="button" class="hint" @click="open(r)">
              <Icon :name="RECENT_ICON[r.kind]" class="ico quiet" />
              <span class="main">{{ r.label }}</span>
            </button>
            <button type="button" class="drop" :aria-label="`${r.label} aramasını sil`" @click="recent.remove(r.to)"><Icon name="ph:x-bold" /></button>
          </div>
        </div>

        <div v-else-if="showHints" class="hints" @mousedown.prevent>
          <template v-if="hints.artists.length">
            <p class="group">Sanatçılar</p>
            <button v-for="a in hints.artists" :key="a.slug" type="button" class="hint" @click="open({ label: a.name, to: `/sanatci/${a.slug}`, kind: 'artist' })">
              <Icon name="ph:user-sound-fill" class="ico" />
              <span class="main">{{ a.name }}</span>
              <span class="side">{{ a.count }} etkinlik</span>
            </button>
          </template>
          <template v-if="hints.events.length">
            <p class="group">Etkinlikler</p>
            <button v-for="e in hints.events" :key="e.id" type="button" class="hint" @click="open({ label: e.title, to: eventPath(e), kind: 'event' })">
              <Icon :name="categoryOf(e.cat).icon" class="ico" />
              <span class="main">{{ e.title }}</span>
              <span class="side">{{ dayShort(e.nextStart) }}, {{ e.city }}</span>
            </button>
          </template>
          <template v-if="hints.venues.length">
            <p class="group">Mekanlar</p>
            <button v-for="v in hints.venues" :key="v.slug" type="button" class="hint" @click="open({ label: v.name, to: `/mekan/${v.slug}`, kind: 'venue' })">
              <Icon name="ph:map-pin-fill" class="ico" />
              <span class="main">{{ v.name }}</span>
              <span class="side">{{ v.city }}</span>
            </button>
          </template>
        </div>
      </form>

      <nav class="links" aria-label="Sayfalar">
        <NuxtLink to="/alarmlar" class="nav" aria-label="Alarmlar">
          <Icon name="ph:bell-fill" class="bell" />
          <span class="label">Alarmlar</span>
          <span v-if="alerts.freshTotal.value" class="badge new tabular">{{ alerts.freshTotal.value }}</span>
        </NuxtLink>
        <NuxtLink to="/kaydedilenler" class="nav" aria-label="Kaydedilenler">
          <Icon name="ph:heart-fill" class="heart" />
          <span class="label">Kaydedilenler</span>
          <span v-if="favorites.ids.value.length" class="badge tabular">{{ favorites.ids.value.length }}</span>
        </NuxtLink>
      </nav>
    </div>
  </header>
</template>

<style scoped>
.bar {
  position: sticky;
  top: 0;
  z-index: 50;
  background: rgb(23 19 43 / 0.86);
  backdrop-filter: blur(14px) saturate(1.3);
  border-bottom: 1px solid rgb(51 43 92 / 0.7);
  padding-top: var(--safe-top);
}
.row { display: flex; align-items: center; gap: clamp(8px, 2vw, 24px); min-height: 64px; }

.back { flex: none; display: grid; place-items: center; width: 40px; height: 44px; margin-right: -6px; margin-left: -8px; border-radius: 12px; font-size: 1.25rem; color: var(--soluk); }
.back:hover, .back:active { color: var(--bilet); background: var(--gece-2); }
.mark { flex: none; display: block; transition: transform 0.25s var(--ease); }
.mark:hover { transform: rotate(-2deg); }

.search {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 560px;
  min-height: 44px;
  padding: 0 14px;
  border-radius: 999px;
  background: var(--gece-2);
  border: 1px solid var(--gece-3);
  transition: border-color 0.18s;
}
.search:focus-within { border-color: var(--isik); }
.glass { color: var(--soluk); flex: none; }
.search input { flex: 1; min-width: 0; background: none; border: 0; outline: 0; }
.search input::placeholder { color: var(--soluk); }
.search input::-webkit-search-cancel-button { display: none; }
.wipe { display: grid; place-items: center; width: 32px; height: 32px; margin-right: -6px; border-radius: 50%; color: var(--soluk); }
.wipe:hover { background: var(--gece-3); color: var(--bilet); }

.hints {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  max-height: min(70vh, 520px);
  overflow-y: auto;
  padding: 8px;
  background: var(--gece-2);
  border: 1px solid var(--gece-3);
  border-radius: 16px;
  box-shadow: 0 24px 60px rgb(8 5 24 / 0.6);
}
.group { display: flex; justify-content: space-between; align-items: center; padding: 8px 10px 4px; font-size: 0.78rem; color: var(--soluk); }
.forget { font-size: 0.78rem; text-decoration: underline; text-underline-offset: 3px; }
.forget:hover { color: var(--bilet); }
.hint-row { display: flex; align-items: center; }
.hint { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 6px 10px; border-radius: 10px; text-align: left; }
.hint:hover, .hint:focus-visible { background: var(--gece-3); }
.hint .ico { flex: none; color: var(--isik); }
.hint .ico.quiet { color: var(--soluk); }
.hint .main { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.hint .side { flex: none; font-size: 0.82rem; color: var(--soluk); }
.drop { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; color: var(--soluk); font-size: 0.8rem; }
.drop:hover { background: var(--gece-3); color: var(--bilet); }

.links { flex: none; display: flex; gap: 2px; margin-left: auto; }
.nav { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 12px; border-radius: 999px; font-weight: 500; color: var(--soluk); }
.nav:hover, .nav.router-link-active { color: var(--bilet); background: var(--gece-2); }
.nav :deep(svg) { font-size: 1.15rem; }
.nav .heart { color: var(--tukendi); }
.nav .bell { color: var(--isik); }
.badge { min-width: 22px; padding: 1px 6px; border-radius: 999px; background: var(--gece-3); color: var(--bilet); font-size: 0.78rem; text-align: center; }
.badge.new { background: var(--isik); color: var(--murekkep); font-weight: 700; }

@media (max-width: 900px) {
  .nav { padding: 0 8px; }
  .nav .label { display: none; }
}
@media (max-width: 720px) {
  .row { min-height: 58px; }
  .hints { position: fixed; top: calc(62px + var(--safe-top)); left: var(--gutter); right: var(--gutter); }
  .hint .side { display: none; }
}
</style>
