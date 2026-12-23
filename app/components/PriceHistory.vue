<script setup lang="ts">
// The cheapest ticket for one date over time, as a stepped line: a price holds until the next one replaces it.
interface Step { at: string, price: number | null, source: string | null }
const props = defineProps<{ histories: { session: string, steps: Step[] }[] }>()

const picked = ref(0)
const history = computed(() => props.histories[picked.value] ?? props.histories[0]!)
// Taken once on the server, so the browser draws the very same line.
const now = useState('price-now', () => Date.now())
const known = computed(() => history.value.steps.filter((s): s is Step & { price: number } => s.price != null))
const low = computed(() => known.value.reduce((a, b) => (b.price < a.price ? b : a)))
const high = computed(() => known.value.reduce((a, b) => (b.price > a.price ? b : a)))
const last = computed(() => history.value.steps.at(-1)!)
const start = computed(() => Date.parse(history.value.steps[0]!.at))
const day = (at: string | number) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' }).format(new Date(at))

const x = (t: number) => ((t - start.value) / Math.max(1, now.value - start.value)) * 100
const y = (price: number) => 92 - ((price - low.value.price) / (high.value.price - low.value.price)) * 84
const line = computed(() => {
  let d = '', drawing = false
  history.value.steps.forEach((s, i, all) => {
    const from = x(Date.parse(s.at)), to = all[i + 1] ? x(Date.parse(all[i + 1]!.at)) : 100
    if (s.price == null) { drawing = false; return }
    d += `${drawing ? 'L' : 'M'}${from.toFixed(2)} ${y(s.price).toFixed(2)}L${to.toFixed(2)} ${y(s.price).toFixed(2)}`
    drawing = true
  })
  return d
})
const summary = computed(() => {
  if (last.value.price == null) return `Biletler tükendi. En ucuz bilet ${lira(low.value.price)} ile ${lira(high.value.price)} arasında değişti.`
  if (last.value.price <= low.value.price) return `Şu anki ${lira(last.value.price)}, gördüğümüz en düşük fiyat. En yükseği ${lira(high.value.price)} oldu.`
  return `Şu an ${lira(last.value.price)}. Gördüğümüz en düşük fiyat ${lira(low.value.price)} (${day(low.value.at)}).`
})

const at = ref<number | null>(null)
function point(e: PointerEvent) {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  at.value = Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100))
}
const hovered = computed(() => {
  if (at.value == null) return null
  const t = start.value + (at.value / 100) * (now.value - start.value)
  const step = history.value.steps.findLast(s => Date.parse(s.at) <= t) ?? history.value.steps[0]!
  return { t, step }
})
</script>

<template>
  <section class="prices" aria-label="Fiyat geçmişi">
    <h2>Fiyat geçmişi</h2>
    <div v-if="histories.length > 1" class="rail" role="group" aria-label="Tarih seç">
      <button v-for="(h, i) in histories" :key="h.session" type="button" class="chip small" :aria-pressed="picked === i" @click="picked = i; at = null">{{ dayShort(h.session) }} {{ timeOf(h.session) }}</button>
    </div>
    <p class="summary">{{ summary }}</p>

    <div class="chart" aria-hidden="true">
      <div class="plot" @pointermove="point" @pointerdown="point" @pointerleave="at = null">
        <span class="tick tabular" :style="{ top: `${y(high.price)}%` }">{{ lira(high.price) }}</span>
        <span class="tick tabular" :style="{ top: `${y(low.price)}%` }">{{ lira(low.price) }}</span>
        <i class="rule" :style="{ top: `${y(high.price)}%` }" /><i class="rule" :style="{ top: `${y(low.price)}%` }" />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path :d="line" vector-effect="non-scaling-stroke" /></svg>
        <i v-if="last.price != null" class="dot" :style="{ top: `${y(last.price)}%` }" />
        <template v-if="hovered">
          <i class="cross" :style="{ left: `${at}%` }" />
          <span class="tip" :class="{ left: at! > 50 }" :style="{ left: `${at}%` }"><strong class="tabular">{{ hovered.step.price == null ? 'Tükendi' : lira(hovered.step.price) }}</strong> {{ day(hovered.t) }}<template v-if="hovered.step.source">, {{ SELLER_NAMES[hovered.step.source] ?? hovered.step.source }}</template></span>
        </template>
      </div>
      <p class="ends"><span>{{ day(start) }}</span><span>Bugün</span></p>
    </div>

    <details>
      <summary>Tüm değişiklikler</summary>
      <ul>
        <li v-for="s in [...history.steps].reverse()" :key="s.at"><span><strong class="tabular">{{ s.price == null ? 'Tükendi' : lira(s.price) }}</strong><template v-if="s.source"> {{ SELLER_NAMES[s.source] ?? s.source }}</template></span><small>{{ day(s.at) }}</small></li>
      </ul>
    </details>
    <p class="fine">Bu tarihin en ucuz bileti. Ucuz kategori tükenince de fiyat yükselir; bu her zaman zam demek değildir.</p>
  </section>
</template>

<style scoped>
.prices { margin-top: 34px; }
h2 { font-family: var(--display); font-stretch: 82%; font-weight: 800; font-size: clamp(1.25rem, 2.6vw, 1.6rem); letter-spacing: -0.02em; margin-bottom: 12px; }
.rail { margin-bottom: 12px; }
.summary { max-width: 62ch; }
.chart { position: relative; margin-top: 18px; padding-left: 64px; }
.plot { position: relative; height: 150px; touch-action: pan-y; cursor: crosshair; }
.plot svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.plot path { fill: none; stroke: var(--isik); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.rule { position: absolute; left: 0; right: 0; height: 1px; background: var(--gece-3); }
.tick { position: absolute; left: -64px; width: 56px; text-align: right; font-size: 0.8rem; line-height: 1; color: var(--soluk); transform: translateY(-50%); }
.dot { position: absolute; right: -5px; width: 10px; height: 10px; border-radius: 50%; background: var(--isik); box-shadow: 0 0 0 2px var(--gece); transform: translateY(-50%); }
.cross { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--soluk); pointer-events: none; }
.tip { position: absolute; top: -8px; margin-left: 10px; padding: 6px 10px; border-radius: 8px; background: var(--bilet); color: var(--murekkep); font-size: 0.82rem; white-space: nowrap; pointer-events: none; }
.tip.left { margin-left: -10px; transform: translateX(-100%); }
.ends { display: flex; justify-content: space-between; margin-top: 8px; font-size: 0.8rem; color: var(--soluk); }
details { margin-top: 12px; font-size: 0.92rem; }
summary { cursor: pointer; color: var(--soluk); }
ul { list-style: none; margin: 8px 0 0; padding: 0; }
li { display: flex; justify-content: space-between; gap: 16px; padding: 8px 0; border-top: 1px solid var(--gece-3); }
li strong { margin-right: 8px; }
li small { color: var(--soluk); }
.fine { margin-top: 10px; max-width: 62ch; font-size: 0.84rem; color: var(--soluk); }
</style>
