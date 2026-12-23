// The filter state lives in the URL, so any search can be bookmarked or sent to a friend.
import type { LocationQueryRaw } from 'vue-router'

const q1 = (v: unknown) => String(v ?? '')
const list = (v: unknown) => String(v ?? '').split(',').map(s => s.trim()).filter(Boolean)

export function useFilters() {
  const route = useRoute()
  const router = useRouter()
  const myCities = useCookie<string[]>('sehirler', { default: () => [], maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })

  const state = computed(() => {
    const q = route.query
    return {
      q: String(q.q ?? ''),
      cities: list(q.sehir),
      cats: list(q.kategori),
      subs: list(q.tur),
      sellers: list(q.satici),
      preset: String(q.zaman ?? ''),
      from: String(q.bas ?? ''),
      to: String(q.bit ?? ''),
      priceMax: q.fiyat ? Number(q.fiyat) : null,
      multi: q.coklu === '1',
      showSoldOut: q.tukenen === '1',
      sort: String(q.sirala ?? 'tarih'),
      side: String(q.yaka ?? ''),
      districts: list(q.ilce),
      allOngoing: q.surekli === 'hepsi',
      onlyOngoing: q.surekli === '1',
      saving: q.ucuz === '1',
      map: q.gorunum === 'harita',
    }
  })

  /** The date range the current state means, whichever way it was chosen. */
  const range = computed(() => {
    const s = state.value
    if (s.preset) return presetRange(s.preset)
    if (s.from) return { from: s.from, to: s.to || s.from }
    return null
  })

  /** What the API needs. */
  const apiQuery = computed(() => {
    const s = state.value
    return {
      q: s.q || undefined,
      sehir: s.cities.join(',') || undefined,
      kategori: s.cats.join(',') || undefined,
      tur: s.subs.join(',') || undefined,
      satici: s.sellers.join(',') || undefined,
      bas: range.value?.from,
      bit: range.value?.to,
      fiyat: s.priceMax ?? undefined,
      coklu: s.multi ? '1' : undefined,
      tukenen: s.showSoldOut ? '1' : undefined,
      sirala: s.sort === 'tarih' ? undefined : s.sort,
      yaka: s.side || undefined,
      ilce: s.districts.join(',') || undefined,
      surekli: s.allOngoing ? 'hepsi' : q1(route.query.surekli) === '1' ? '1' : undefined,
      ucuz: s.saving ? '1' : undefined,
      sayfa: pageOf(route.query) > 1 ? pageOf(route.query) : undefined,
    }
  })

  function patch(changes: LocationQueryRaw) {
    // Another filter is another list: back to its first page.
    const next: LocationQueryRaw = { ...route.query, sayfa: undefined, ...changes }
    for (const k of Object.keys(next)) if (next[k] == null || next[k] === '') delete next[k]
    router.replace({ path: '/', query: next })
  }

  const toggleIn = (current: string[], value: string) => (current.includes(value) ? current.filter(v => v !== value) : [...current, value])

  function setCities(cities: string[]) {
    myCities.value = cities
    // Side and district belong to İstanbul; they go when the search is no longer İstanbul alone.
    const istanbulOnly = cities.length === 1 && cities[0] === 'İstanbul'
    patch({ sehir: cities.join(','), ...(istanbulOnly ? {} : { yaka: undefined, ilce: undefined }) })
  }

  function inIstanbul(changes: LocationQueryRaw) {
    myCities.value = ['İstanbul']
    patch({ sehir: 'İstanbul', ...changes })
  }

  function toggleCat(id: string) {
    const cats = toggleIn(state.value.cats, id)
    // Sub-categories only make sense while exactly their own category is selected.
    patch({ kategori: cats.join(','), tur: undefined })
  }

  const activeCount = computed(() => {
    const s = state.value
    return s.sellers.length + (s.priceMax != null ? 1 : 0) + (s.multi ? 1 : 0) + (s.showSoldOut ? 1 : 0) + (s.saving ? 1 : 0) + (s.allOngoing ? 1 : 0)
  })

  const istanbulOnly = computed(() => state.value.cities.length === 1 && state.value.cities[0] === 'İstanbul')

  return {
    state, range, apiQuery, myCities, activeCount, istanbulOnly, patch,
    setQ: (q: string) => patch({ q }),
    setCities,
    toggleCity: (c: string) => setCities(toggleIn(state.value.cities, c)),
    toggleCat,
    toggleSub: (id: string) => patch({ tur: toggleIn(state.value.subs, id).join(',') }),
    // A side or a district narrows the search to İstanbul; one replaces the other.
    toggleDistrict: (name: string) => inIstanbul({ ilce: toggleIn(state.value.districts, name).join(','), yaka: undefined }),
    setSide: (side: string) => inIstanbul({ yaka: state.value.side === side ? undefined : side, ilce: undefined }),
    toggleSeller: (id: string) => patch({ satici: toggleIn(state.value.sellers, id).join(',') }),
    setPreset: (id: string) => patch({ zaman: id, bas: undefined, bit: undefined }),
    setRange: (from: string, to = from) => patch({ zaman: undefined, bas: from, bit: to }),
    clearDates: () => patch({ zaman: undefined, bas: undefined, bit: undefined }),
    clearAll: () => router.replace({ path: '/', query: state.value.cities.length ? { sehir: state.value.cities.join(',') } : {} }),
  }
}
