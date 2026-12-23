// Long lists come in pages with addresses of their own (?sayfa=2), which a crawler can follow. For a visitor the button
// underneath adds the next page to the same list instead.
interface Page<T> { total: number, pages: number, items: T[] }

/** The page the address asks for. */
export const pageOf = (query: Record<string, unknown>) => Math.max(1, Math.floor(Number(query.sayfa)) || 1)
/** An address with its page number: the first page has none. */
export const withPage = (path: string, page: number) => (page > 1 ? `${path}${path.includes('?') ? '&' : '?'}sayfa=${page}` : path)

export function useMorePages<T>(data: Ref<Page<T> | null | undefined>, query: Ref<Record<string, unknown>>, first: Ref<number>) {
  const extra = shallowRef<T[]>([])
  const added = ref(0)
  const loading = ref(false)
  watch(query, () => { extra.value = []; added.value = 0 })

  const last = computed(() => first.value + added.value)
  const pages = computed(() => data.value?.pages ?? 1)
  const items = computed(() => [...(data.value?.items ?? []), ...extra.value] as T[])

  async function more() {
    const asked = query.value
    loading.value = true
    try {
      const next = await $fetch<Page<T>>('/api/events', { query: { ...asked, sayfa: last.value + 1 } })
      // The filters changed meanwhile: these belong to another list.
      if (query.value !== asked) return
      extra.value = [...extra.value, ...next.items]
      added.value++
    }
    finally { loading.value = false }
  }
  return { items, last, pages, loading, more }
}
