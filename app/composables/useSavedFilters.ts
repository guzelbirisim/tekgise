// Filter combinations you have used are remembered automatically in this browser,
// so "this weekend, İzmir, concerts" is one tap away next time.
export interface SavedFilter { label: string, to: string, usedAt: number }

const KEY = 'tekgise:son-filtreler'
const MAX = 6
// A filter set counts as "used" once you have stayed on it this long.
const SETTLE_MS = 2500
// Only these make a filter worth remembering; a text search alone already goes to recent searches.
const FILTER_KEYS = ['sehir', 'kategori', 'tur', 'satici', 'zaman', 'fiyat', 'coklu']
const KEPT_KEYS = [...FILTER_KEYS, 'q', 'sirala']

export function useSavedFilters() {
  const items = useState<SavedFilter[]>('saved-filters', () => [])
  const loaded = useState('saved-filters-loaded', () => false)

  onMounted(() => {
    if (loaded.value) return
    loaded.value = true
    try { items.value = JSON.parse(localStorage.getItem(KEY) ?? '[]') }
    catch { items.value = [] }
  })

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(items.value)) }
    catch { /* private mode: remembered for this visit only */ }
  }

  /** Canonical link for a query: fixed key order, picked-day ranges left out because they go stale. */
  function linkOf(query: Record<string, unknown>): string | null {
    if (!FILTER_KEYS.some(k => query[k])) return null
    const params = new URLSearchParams()
    for (const k of KEPT_KEYS) if (query[k]) params.set(k, String(query[k]))
    return `/?${params}`
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  function note(query: Record<string, unknown>, label: string) {
    clearTimeout(timer)
    const to = linkOf(query)
    if (!to) return
    timer = setTimeout(() => {
      items.value = [{ label, to, usedAt: Date.now() }, ...items.value.filter(x => x.to !== to)].slice(0, MAX)
      save()
    }, SETTLE_MS)
  }
  onBeforeUnmount(() => clearTimeout(timer))

  function remove(to: string) {
    items.value = items.value.filter(x => x.to !== to)
    save()
  }

  return { items, note, remove, linkOf }
}
