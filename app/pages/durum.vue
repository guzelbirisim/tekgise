<script setup lang="ts">
interface Run { at: string, count: number, ok: number, note: string | null }
interface Source { source: string, label: string, sessions: number, events: number, detailed: number, priced: number, pending: number, failed: number, lastSeen: string | null, lastGood: string | null, list: Run | null, detail: Run | null }
const { data } = useLazyFetch<{ sources: Source[], totals: any, corrections: number, builtAt: string | null, refreshedAt: string | null }>('/api/status')

const pct = (a: number, b: number) => (b ? `%${Math.round((a / b) * 100)}` : '–')
// A seller is in trouble when its last listing failed, or when it has not been seen for two days.
const state = (s: Source) => {
  if (s.list && !s.list.ok) return { text: `${s.list.note ?? 'Son liste başarısız'}${s.lastGood ? ` (en son ${ago(s.lastGood)} çalıştı)` : ''}`, bad: true }
  if (!s.lastSeen) return { text: s.list ? 'Kayıtlı etkinlik yok' : 'Hiç çekilmedi', bad: true }
  if (Date.now() - Date.parse(s.lastSeen) > 2 * 86400e3) return { text: `${ago(s.lastSeen)} görüldü`, bad: true }
  if (s.detail && !s.detail.ok) return { text: `Detaylarda sorun: ${s.detail.note}`, bad: true }
  return { text: 'Çalışıyor', bad: false }
}
useSeo(() => ({ title: 'Durum – tekgişe' }))
</script>

<template>
  <main v-if="data" class="wrap page">
    <h1>Durum</h1>
    <p class="lead">
      {{ data.totals.events.toLocaleString('tr-TR') }} etkinlik, {{ data.totals.multiSeller.toLocaleString('tr-TR') }} tanesi birden fazla satıcıda.
      Son güncelleme {{ ago(data.refreshedAt ?? data.builtAt) || 'bilinmiyor' }}.
    </p>

    <div class="table" role="table" aria-label="Satıcılar">
      <div class="row head" role="row">
        <span role="columnheader">Satıcı</span><span role="columnheader">Durum</span><span role="columnheader">Etkinlik</span><span role="columnheader">Seans</span><span role="columnheader">Fiyatı olan</span><span role="columnheader">Bekleyen</span><span role="columnheader">Son liste</span>
      </div>
      <div v-for="s in data.sources" :key="s.source" class="row" role="row">
        <strong role="cell">{{ s.label }}</strong>
        <span role="cell" class="state" :class="{ bad: state(s).bad }"><Icon :name="state(s).bad ? 'ph:warning-fill' : 'ph:check-circle-fill'" />{{ state(s).text }}</span>
        <span role="cell" class="tabular" data-label="Etkinlik">{{ s.events.toLocaleString('tr-TR') }}</span>
        <span role="cell" class="tabular" data-label="Seans">{{ s.sessions.toLocaleString('tr-TR') }}</span>
        <span role="cell" class="tabular" data-label="Fiyatı olan">{{ pct(s.priced, s.sessions) }}</span>
        <span role="cell" class="tabular" data-label="Bekleyen">{{ s.pending }}<template v-if="s.failed"> ({{ s.failed }} hatalı)</template></span>
        <span role="cell" data-label="Son liste">{{ s.list ? `${ago(s.list.at)}, ${s.list.count}` : 'kayıt yok' }}</span>
      </div>
    </div>

    <ul class="facts">
      <li><strong class="tabular">{{ data.totals.unpriced }}</strong> etkinliğin fiyatı yok</li>
      <li><strong class="tabular">{{ data.totals.uncategorised }}</strong> etkinliğin kategorisi belirsiz <NuxtLink to="/duzeltmeler">düzelt</NuxtLink></li>
      <li><strong class="tabular">{{ data.totals.ongoing }}</strong> yer her gün açık sayılıyor</li>
      <li><strong class="tabular">{{ data.corrections }}</strong> elle düzeltme kayıtlı</li>
    </ul>
  </main>
</template>

<style scoped>
.page { padding-top: clamp(28px, 6vw, 64px); min-height: 60vh; }
h1 { font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: clamp(2.4rem, 7vw, 5rem); line-height: 1; letter-spacing: -0.025em; }
.lead { margin: 14px 0 28px; max-width: 60ch; color: var(--soluk); }
.row { display: grid; grid-template-columns: 1.1fr 2fr repeat(4, 0.8fr) 1.2fr; gap: 12px; align-items: center; padding: 12px 0; border-top: 1px solid var(--gece-3); }
.head { border-top: 0; font-size: 0.82rem; color: var(--soluk); }
.state { display: inline-flex; align-items: center; gap: 6px; min-width: 0; overflow-wrap: anywhere; color: #8be0a4; }
.state :deep(svg), .state :deep(.iconify) { flex: none; }
.state.bad { color: var(--tukendi); }
.facts { list-style: none; margin: 34px 0 0; padding: 0; display: grid; gap: 8px; color: var(--soluk); }
.facts strong { color: var(--bilet); }
.facts a { margin-left: 6px; color: var(--isik); text-decoration: underline; text-underline-offset: 3px; }
@media (max-width: 820px) {
  .head { display: none; }
  .row { grid-template-columns: 1fr 1fr; gap: 4px 12px; }
  .row strong { grid-column: 1 / -1; font-size: 1.05rem; }
  .state { grid-column: 1 / -1; }
  .row [data-label]::before { content: attr(data-label) ': '; color: var(--soluk); }
}
</style>
