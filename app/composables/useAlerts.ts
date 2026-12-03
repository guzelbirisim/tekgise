// Alerts are saved searches kept on the server for this browser. An alert is "new" when events
// matching it were first seen after you last looked.
import type { CardEvent } from '~/components/EventCard.vue'

export interface Alert { id: number, label: string, link: string, query: Record<string, string>, createdAt: string, seenAt: string, total: number, fresh: number, items: CardEvent[] }

// Must match ALERT_KEYS in core/query.ts, in the same order, so the stored query compares equal.
const KEYS = ['q', 'sehir', 'kategori', 'tur', 'satici', 'fiyat', 'coklu', 'sanatci', 'mekan', 'yaka', 'ilce']

export function alertQueryOf(q: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const k of KEYS) if (q[k] != null && q[k] !== '') out[k] = String(q[k])
  return out
}

export function useAlerts() {
  const alerts = useState<Alert[]>('alerts', () => [])
  const loaded = useState('alerts-loaded', () => false)

  async function refresh() {
    alerts.value = await $fetch<Alert[]>('/api/alerts')
    loaded.value = true
  }
  onMounted(() => { if (!loaded.value) refresh() })

  const find = (query: Record<string, unknown>) => {
    const key = JSON.stringify(alertQueryOf(query))
    return alerts.value.find(a => JSON.stringify(a.query) === key) ?? null
  }

  async function create(label: string, query: Record<string, unknown>, link: string) {
    await $fetch('/api/alerts', { method: 'POST', body: { label, query: alertQueryOf(query), link } })
    await refresh()
  }
  async function remove(id: number) {
    await $fetch(`/api/alerts/${id}`, { method: 'DELETE' })
    alerts.value = alerts.value.filter(a => a.id !== id)
  }
  async function markSeen(id: number) {
    await $fetch(`/api/alerts/${id}`, { method: 'POST' })
    const a = alerts.value.find(x => x.id === id)
    if (a) { a.fresh = 0; a.items = [] }
  }

  const freshTotal = computed(() => alerts.value.reduce((n, a) => n + a.fresh, 0))
  return { alerts, loaded, refresh, find, create, remove, markSeen, freshTotal }
}
