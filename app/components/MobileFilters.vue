<script setup lang="ts">
// Every filter in one sheet, for phones. Tabs along the top jump between sections; results update as you tap,
// and the button at the bottom always says how many events the current choice gives.
import type { FilterSection } from '~/composables/useFilterSheet'

interface Facet { value: string | null, count: number }
const props = defineProps<{ facets: { cities: Facet[], cats: Facet[], subs: Facet[], sellers: Facet[], sides: Facet[], districts: Facet[] }, total: number }>()

const f = useFilters()
const sheet = useFilterSheet()
const body = ref<HTMLElement>()

const TABS: { id: FilterSection, label: string }[] = [
  { id: 'when', label: 'Tarih' }, { id: 'where', label: 'Yer' }, { id: 'what', label: 'Tür' }, { id: 'price', label: 'Fiyat' }, { id: 'more', label: 'Diğer' },
]
const SORTS = [{ id: 'tarih', label: 'Tarihe göre' }, { id: 'populer', label: 'Popüler olanlar' }, { id: 'fiyat', label: 'En ucuz önce' }, { id: 'yeni', label: 'Yeni eklenenler' }]

// How many choices are active in each section, shown as a dot on its tab.
const active = computed<Record<FilterSection, number>>(() => {
  const s = f.state.value
  return {
    when: f.range.value ? 1 : 0,
    where: s.cities.length + (s.side ? 1 : 0) + s.districts.length,
    what: s.cats.length + s.subs.length,
    price: s.priceMax != null ? 1 : 0,
    more: s.sellers.length + (s.multi ? 1 : 0) + (s.saving ? 1 : 0) + (s.showSoldOut ? 1 : 0) + (s.allOngoing ? 1 : 0) + (s.sort !== 'tarih' ? 1 : 0),
  }
})

function jump(id: FilterSection, smooth = true) {
  sheet.section.value = id
  const target = body.value?.querySelector<HTMLElement>(`[data-section="${id}"]`)
  // The sheet's own scroller is the nearest scrolling parent of its content.
  const scroller = body.value?.closest<HTMLElement>('.body')
  if (target && scroller) scroller.scrollTo({ top: target.offsetTop - 54, behavior: smooth ? 'smooth' : 'auto' })
}
// While the sheet is scrolled by hand, the tab for the section in view lights up.
function follow(e: Event) {
  const scroller = e.target as HTMLElement
  const sections = [...(body.value?.querySelectorAll<HTMLElement>('[data-section]') ?? [])]
  const current = sections.filter(s => s.offsetTop - 70 <= scroller.scrollTop).at(-1) ?? sections[0]
  // At the very bottom the last section may be too short to reach the top; it still counts as current.
  const atEnd = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4
  const id = (atEnd ? sections.at(-1) : current)?.dataset.section as FilterSection | undefined
  if (id) sheet.section.value = id
}
let scroller: HTMLElement | null | undefined
watch(sheet.open, async (open) => {
  scroller?.removeEventListener('scroll', follow)
  if (!open) return
  await nextTick()
  requestAnimationFrame(() => {
    jump(sheet.section.value, false)
    scroller = body.value?.closest<HTMLElement>('.body')
    scroller?.addEventListener('scroll', follow, { passive: true })
  })
})
onBeforeUnmount(() => scroller?.removeEventListener('scroll', follow))
</script>

<template>
  <FilterPanel title="Filtreler" :open="sheet.open.value" full :done="`${total.toLocaleString('tr-TR')} etkinliği göster`" @close="sheet.hide()">
    <div ref="body" class="sheet">
      <nav class="tabs" aria-label="Filtre bölümleri">
        <button v-for="t in TABS" :key="t.id" class="tab" :aria-current="sheet.section.value === t.id" @click="jump(t.id)">
          {{ t.label }}<span v-if="active[t.id]" class="pip tabular">{{ active[t.id] }}</span>
        </button>
      </nav>

      <section data-section="when">
        <h3>Ne zaman?</h3>
        <PickWhen />
      </section>
      <section data-section="where">
        <h3>Nerede?</h3>
        <PickWhere :cities="facets.cities" :sides="facets.sides" :districts="facets.districts" :limit="8" />
      </section>
      <section data-section="what">
        <h3>Ne tür etkinlik?</h3>
        <PickWhat :cats="facets.cats" :subs="facets.subs" />
      </section>
      <section data-section="price">
        <h3>En fazla ne kadar?</h3>
        <PickMore part="price" :sellers="facets.sellers" />
      </section>
      <section data-section="more">
        <h3>Sıralama</h3>
        <div class="f-chips">
          <button v-for="s in SORTS" :key="s.id" class="chip small" :aria-pressed="f.state.value.sort === s.id" @click="f.patch({ sirala: s.id === 'tarih' ? undefined : s.id })">{{ s.label }}</button>
        </div>
        <h3 class="gap">Satıcı</h3>
        <PickMore part="sellers" :sellers="facets.sellers" />
        <h3 class="gap">Diğer</h3>
        <PickMore part="options" :sellers="facets.sellers" />
      </section>
    </div>
    <template #footer>
      <button class="clear" @click="f.clearAll()">Temizle</button>
    </template>
  </FilterPanel>
</template>

<style scoped>
.sheet { position: relative; }
.tabs {
  position: sticky;
  top: -8px;
  z-index: 2;
  display: flex;
  gap: 2px;
  margin: -8px -18px 8px;
  padding: 8px 10px;
  background: var(--gece-2);
  border-bottom: 1px solid var(--gece-3);
  overflow-x: auto;
  scrollbar-width: none;
}
.tab { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-height: 40px; padding: 0 4px; border-radius: 999px; font-weight: 600; font-size: 0.92rem; color: var(--soluk); }
.tab[aria-current='true'] { background: var(--gece-3); color: var(--bilet); }
.pip { min-width: 18px; padding: 0 5px; border-radius: 999px; background: var(--isik); color: var(--murekkep); font-size: 0.72rem; font-weight: 700; line-height: 18px; text-align: center; }
section { padding: 14px 0 20px; border-bottom: 1px solid rgb(51 43 92 / 0.7); }
section:last-child { border-bottom: 0; padding-bottom: 6px; }
h3 { margin-bottom: 12px; font-family: var(--display); font-stretch: 86%; font-weight: 750; font-size: 1.12rem; }
h3.gap { margin-top: 22px; }
.clear { min-height: 44px; padding: 0 6px; color: var(--soluk); text-decoration: underline; text-underline-offset: 3px; }
</style>
