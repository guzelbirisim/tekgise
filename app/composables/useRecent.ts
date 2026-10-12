// The last things you searched for or opened from the search box, kept in this browser.
export interface Recent { label: string, to: string, kind: 'search' | 'artist' | 'venue' | 'event' }

const KEY = 'tekgise:son-aramalar'
const MAX = 8

export function useRecent() {
  const items = useState<Recent[]>('recent', () => [])
  const loaded = useState('recent-loaded', () => false)

  onMounted(() => {
    if (loaded.value) return
    loaded.value = true
    try { items.value = JSON.parse(localStorage.getItem(KEY) ?? '[]') }
    catch { items.value = [] }
  })

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(items.value)) }
    catch { /* private mode: the list lasts for this visit */ }
  }
  function add(r: Recent) {
    if (!r.label.trim()) return
    items.value = [r, ...items.value.filter(x => x.to !== r.to)].slice(0, MAX)
    save()
  }
  function remove(to: string) {
    items.value = items.value.filter(x => x.to !== to)
    save()
  }
  function clear() {
    items.value = []
    save()
  }
  return { items, add, remove, clear }
}
