// Saved events live on the server under this browser's profile, so a linked phone and laptop share them.
const OLD_KEY = 'tekgise:favoriler'

export function useFavorites() {
  const ids = useState<string[]>('favorites', () => [])
  const loaded = useState('favorites-loaded', () => false)
  const { offer } = usePushOffer()

  onMounted(async () => {
    if (loaded.value) return
    loaded.value = true
    // Earlier versions kept the list in the browser; move it across once.
    let old: string[] = []
    try { old = JSON.parse(localStorage.getItem(OLD_KEY) ?? '[]') }
    catch { /* nothing to move */ }
    ids.value = old.length ? await $fetch<string[]>('/api/favorites', { method: 'POST', body: { ids: old } }) : await $fetch<string[]>('/api/favorites')
    if (old.length) localStorage.removeItem(OLD_KEY)
  })

  async function toggle(id: string) {
    const on = !ids.value.includes(id)
    ids.value = on ? [id, ...ids.value] : ids.value.filter(x => x !== id)
    ids.value = await $fetch<string[]>('/api/favorites', { method: 'POST', body: { id, on } })
    if (on) offer()
  }

  return { ids, loaded, toggle, has: (id: string) => ids.value.includes(id) }
}
