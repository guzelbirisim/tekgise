<script setup lang="ts">
// The current search on a map: one dot per venue, sized by how many events it has.
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const props = defineProps<{ query: Record<string, unknown> }>()
interface Point { slug: string, name: string, city: string | null, lat: number, lon: number, count: number, next: string, titles: string[] }

const el = useTemplateRef<HTMLElement>('mapEl')
const info = ref<{ total: number, shown: number } | null>(null)
let map: L.Map | undefined
let layer: L.LayerGroup | undefined

const escape = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

async function draw() {
  const data = await $fetch<{ total: number, points: Point[] }>('/api/map', { query: props.query })
  if (!map) return
  layer?.remove()
  layer = L.layerGroup().addTo(map)
  for (const p of data.points) {
    const more = p.count > p.titles.length ? `<li class="more">+${p.count - p.titles.length} etkinlik daha</li>` : ''
    L.circleMarker([p.lat, p.lon], { radius: Math.min(22, 6 + Math.sqrt(p.count) * 2.6), color: '#17132b', weight: 2, fillColor: '#ffb627', fillOpacity: 0.92 })
      .bindPopup(`<a class="venue" href="/mekan/${p.slug}">${escape(p.name)}</a><ul>${p.titles.map(t => `<li>${escape(t)}</li>`).join('')}${more}</ul>`)
      .addTo(layer)
  }
  info.value = { total: data.total, shown: data.points.reduce((n, p) => n + p.count, 0) }
  map.invalidateSize()
  // A seller's wrong coordinates can put one venue on another continent; frame the bulk, not the stray.
  const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!
  const midLat = median(data.points.map(p => p.lat)), midLon = median(data.points.map(p => p.lon))
  const cities = new Set(data.points.map(p => p.city)).size
  const reach = cities > 3 ? 12 : 2.5
  const framed = data.points.filter(p => Math.abs(p.lat - midLat) < reach && Math.abs(p.lon - midLon) < reach * 1.6)
  if (framed.length) map.fitBounds(L.latLngBounds(framed.map(p => [p.lat, p.lon] as [number, number])).pad(0.12), { maxZoom: 14 })
}

onMounted(async () => {
  await nextTick()
  if (!el.value) return
  map = L.map(el.value, { zoomControl: true, attributionControl: true }).setView([39.2, 34.8], 6)
  // OpenStreetMap's own tiles need no key; they are darkened in CSS to sit on the night background.
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    // The site sends no referrer by default (for the sellers' images); OpenStreetMap's tile policy requires one.
    referrerPolicy: 'strict-origin-when-cross-origin',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıda bulunanlar',
  }).addTo(map)
  draw()
})
watch(() => props.query, draw, { deep: true })
onBeforeUnmount(() => map?.remove())
</script>

<template>
  <div class="map-wrap">
    <div ref="mapEl" class="map" role="application" aria-label="Etkinlik haritası" />
    <p v-if="info && info.shown < info.total" class="note">Haritada {{ info.shown }} etkinlik var; {{ info.total - info.shown }} tanesinin konumu bilinmiyor.</p>
  </div>
</template>

<style scoped>
.map-wrap { padding-top: 22px; }
.map { height: min(72vh, 720px); border-radius: var(--radius); overflow: hidden; border: 1px solid var(--gece-3); background: var(--gece-2); z-index: 0; }
.note { margin-top: 10px; font-size: 0.86rem; color: var(--soluk); }
.map :deep(.leaflet-tile-pane) { filter: invert(1) hue-rotate(200deg) saturate(0.55) brightness(0.82) contrast(0.92); }
.map :deep(.leaflet-popup-content-wrapper), .map :deep(.leaflet-popup-tip) { background: var(--bilet); color: var(--murekkep); }
.map :deep(.leaflet-popup-content) { margin: 12px 14px; font-family: var(--body); font-size: 0.9rem; }
.map :deep(.venue) { font-family: var(--display); font-stretch: 85%; font-weight: 750; font-size: 1.05rem; color: var(--murekkep); text-decoration: underline; text-underline-offset: 3px; }
.map :deep(ul) { margin: 6px 0 0; padding-left: 18px; }
.map :deep(.more) { list-style: none; margin-left: -18px; opacity: 0.7; }
.map :deep(.leaflet-control-attribution) { background: rgb(23 19 43 / 0.8); color: var(--soluk); }
.map :deep(.leaflet-control-attribution a) { color: var(--bilet); }
</style>
