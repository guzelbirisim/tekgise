<script setup lang="ts">
import type { CardEvent } from '~/components/EventCard.vue'

interface Side { source: string, title: string, venue: string, city: string }
interface Corrections {
  overrides: { id: number, kind: 'merge' | 'split', createdAt: string, a: Side, b: Side }[]
  categories: { key: string, title: string, cat: string, sub: string | null, createdAt: string }[]
}

const { data: loose, refresh: reloadLoose } = useLazyFetch<{ total: number, items: CardEvent[] }>('/api/events', { query: { kategori: 'diger', tukenen: '1' } })
const { data: done, refresh: reloadDone } = useFetch<Corrections>('/api/corrections', { server: false })
interface Reported { id: string, title: string, venue: string | null, city: string | null, nextStart: string | null, gone: boolean, reports: { kind: string, note: string | null, at: string }[] }
const { data: reported, refresh: reloadReported } = useFetch<Reported[]>('/api/reports', { server: false })
async function close(id: string) {
  await $fetch('/api/reports/close', { method: 'POST', body: { id } })
  await reloadReported()
}
const busy = ref<string | null>(null)
const me = useMe()

async function place(e: CardEvent, cat: string) {
  busy.value = e.id
  try {
    await $fetch(`/api/events/${e.id}/fix`, { method: 'POST', body: { action: 'category', cat, sub: null } })
    await Promise.all([reloadLoose(), reloadDone()])
  }
  finally { busy.value = null }
}
async function undo(body: { id?: number, key?: string }) {
  await $fetch('/api/corrections/undo', { method: 'POST', body })
  await Promise.all([reloadLoose(), reloadDone()])
}

const link = resolveComponent('NuxtLink')
const choices = CATEGORY_LIST.filter(c => c.id !== 'diger')
useSeo(() => ({ title: 'Düzeltmeler – tekgişe' }))
</script>

<template>
  <main class="wrap page">
    <h1>Düzeltmeler</h1>
    <p v-if="me.me.value && !me.admin.value" class="locked">Düzeltme yapmak için bu cihazın yetkisi yok. <NuxtLink to="/cihazlar">Cihazlar</NuxtLink> sayfasından yönetici anahtarını gir.</p>

    <section v-if="reported?.length">
      <h2>Ziyaretçilerin bildirdikleri <span class="tabular">{{ reported.length }}</span></h2>
      <ul class="rows">
        <li v-for="r in reported" :key="r.id">
          <component :is="r.gone ? 'span' : link" :to="r.gone ? undefined : `/e/${r.id}`" class="what reported">
            <strong>{{ r.title }}</strong>
            <small>{{ r.gone ? 'Artık listelenmiyor' : [r.venue, r.city, r.nextStart && dayShort(r.nextStart)].filter(Boolean).join(', ') }}</small>
            <span v-for="(x, i) in r.reports" :key="i">{{ REPORT_LABELS[x.kind] ?? x.kind }}<template v-if="x.note">: {{ x.note }}</template> <small>{{ ago(x.at) }}</small></span>
          </component>
          <button class="chip small" @click="close(r.id)">Tamam</button>
        </li>
      </ul>
    </section>

    <section>
      <h2>Kategorisi belirsiz etkinlikler <span class="tabular">{{ loose?.total ?? 0 }}</span></h2>
      <p class="lead">Satıcının etiketinden ve başlıktan çıkarılamayanlar. Bir kategoriye dokununca aynı adlı tüm tarihler oraya taşınır.</p>
      <ul class="rows">
        <li v-for="e in loose?.items ?? []" :key="e.id" :class="{ busy: busy === e.id }">
          <NuxtLink :to="`/e/${e.id}`" class="what">
            <strong>{{ e.title }}</strong>
            <small>{{ e.venue }}, {{ e.city }}, {{ dayShort(e.nextStart) }}</small>
          </NuxtLink>
          <div class="rail picks">
            <button v-for="c in choices" :key="c.id" class="chip small" :disabled="busy === e.id" :aria-label="`${e.title}: ${c.label}`" @click="place(e, c.id)"><Icon :name="c.icon" />{{ c.label }}</button>
          </div>
        </li>
      </ul>
      <p v-if="loose && loose.total > loose.items.length" class="lead">İlk {{ loose.items.length }} tanesi gösteriliyor; bunlar yerleştikçe sıradakiler gelir.</p>
      <p v-if="loose && !loose.total" class="lead">Hepsi yerli yerinde.</p>
    </section>

    <section v-if="done?.overrides.length">
      <h2>Birleştirme ve ayırmalar</h2>
      <ul class="rows">
        <li v-for="o in done.overrides" :key="o.id">
          <span class="what">
            <strong>{{ o.kind === 'merge' ? 'Birleştirildi' : 'Ayrıldı' }}: {{ o.a.title }}</strong>
            <small>{{ SELLER_NAMES[o.a.source] }} ({{ o.a.venue }}) ile {{ SELLER_NAMES[o.b.source] }} ({{ o.b.venue }})</small>
          </span>
          <button class="chip small" @click="undo({ id: o.id })">Geri al</button>
        </li>
      </ul>
    </section>

    <section v-if="done?.categories.length">
      <h2>Elle seçilen kategoriler</h2>
      <ul class="rows">
        <li v-for="c in done.categories" :key="c.key">
          <span class="what"><strong>{{ c.title }}</strong><small>{{ categoryOf(c.cat).label }}<template v-if="c.sub">, {{ categoryOf(c.cat).subs[c.sub] }}</template></small></span>
          <button class="chip small" @click="undo({ key: c.key })">Geri al</button>
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
.page { padding-top: clamp(28px, 6vw, 64px); min-height: 60vh; }
h1 { font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: clamp(2.4rem, 7vw, 5rem); line-height: 1; letter-spacing: -0.025em; }
section { margin-top: clamp(28px, 5vw, 52px); }
h2 { font-family: var(--display); font-stretch: 82%; font-weight: 800; font-size: clamp(1.3rem, 3vw, 1.8rem); letter-spacing: -0.02em; }
h2 span { margin-left: 6px; font-family: var(--body); font-size: 0.9rem; font-weight: 500; color: var(--soluk); }
.lead { margin: 8px 0 14px; max-width: 60ch; color: var(--soluk); }
.locked { margin-top: 16px; padding: 12px 16px; border-radius: 12px; background: var(--gece-2); border: 1px solid var(--tukendi); max-width: 60ch; }
.locked a { color: var(--isik); text-decoration: underline; text-underline-offset: 3px; }
.rows { list-style: none; margin: 0; padding: 0; }
.rows li { display: flex; align-items: center; justify-content: space-between; gap: 10px 20px; padding: 12px 0; border-top: 1px solid var(--gece-3); transition: opacity 0.2s; }
.rows li.busy { opacity: 0.4; }
.what { display: grid; min-width: 0; flex: 0 1 34ch; }
.what.reported { flex-basis: 70ch; overflow-wrap: anywhere; }
.what small { color: var(--soluk); font-size: 0.84rem; }
a.what:hover strong { text-decoration: underline; text-decoration-color: var(--isik); text-underline-offset: 3px; }
.picks { flex: 1; min-width: 0; margin: 0; padding: 0; }
.chip.small { min-height: 36px; padding: 0 12px; font-size: 0.86rem; }
@media (max-width: 720px) {
  .rows li { flex-direction: column; align-items: stretch; }
  .what { flex: none; }
  .picks { margin-inline: calc(var(--gutter) * -1); padding-inline: var(--gutter); }
}
</style>
