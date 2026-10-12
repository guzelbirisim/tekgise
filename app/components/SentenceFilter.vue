<script setup lang="ts">
// The headline is the filter: "Bu hafta sonu İstanbul ve İzmir'de konser". On a desktop each underlined part
// opens its own panel; on a phone they all open the one filter sheet, at the matching section.
interface Facet { value: string | null, count: number }
const props = defineProps<{ cities: Facet[], cats: Facet[], subs: Facet[], total: number }>()

type Part = 'when' | 'where' | 'what'
const f = useFilters()
const mobile = useIsMobile()
const sheet = useFilterSheet()
const open = ref<Part | null>(null)

const whenText = computed(() => {
  const s = f.state.value
  if (s.preset) return PRESETS.find(p => p.id === s.preset)?.label ?? 'Yakında'
  if (f.range.value) return rangeLabel(f.range.value.from, f.range.value.to)
  return 'Yakında'
})

const whereText = computed(() => {
  const c = f.state.value.cities
  if (!c.length) return 'Türkiye\'de'
  if (c.length > 3) return `${c.length} şehirde`
  return joinNames([...c.slice(0, -1), locative(c.at(-1)!)])
})

const whatText = computed(() => {
  const c = f.state.value.cats
  if (!c.length) return 'ne var?'
  if (c.length > 2) return `${c.length} kategori`
  return joinNames(c.map(id => categoryOf(id).label.toLocaleLowerCase('tr')))
})

function toggle(which: Part) {
  if (mobile.value) { sheet.show(which); return }
  open.value = open.value === which ? null : which
}
const showLabel = computed(() => `${props.total.toLocaleString('tr-TR')} etkinliği göster`)
</script>

<template>
  <h1 class="sentence">
    <span class="part">
      <button class="slot" :aria-expanded="open === 'when'" @click="toggle('when')">{{ whenText }}<Icon name="ph:caret-down-bold" class="caret" /></button>
      <FilterPanel v-if="!mobile" title="Ne zaman?" :open="open === 'when'" :done="showLabel" @close="open = null">
        <PickWhen />
      </FilterPanel>
    </span>
    {{ ' ' }}
    <span class="part">
      <button class="slot" :aria-expanded="open === 'where'" @click="toggle('where')">{{ whereText }}<Icon name="ph:caret-down-bold" class="caret" /></button>
      <FilterPanel v-if="!mobile" title="Hangi şehirlerde?" :open="open === 'where'" :done="showLabel" @close="open = null">
        <PickWhere :cities="cities" />
        <template #footer>
          <button v-if="f.state.value.cities.length" class="clear" @click="f.setCities([])">Tüm Türkiye</button>
        </template>
      </FilterPanel>
    </span>
    {{ ' ' }}
    <span class="part">
      <button class="slot" :aria-expanded="open === 'what'" @click="toggle('what')">{{ whatText }}<Icon name="ph:caret-down-bold" class="caret" /></button>
      <FilterPanel v-if="!mobile" title="Ne tür etkinlik?" :open="open === 'what'" :done="showLabel" align="right" @close="open = null">
        <PickWhat :cats="cats" />
        <template #footer>
          <button v-if="f.state.value.cats.length" class="clear" @click="f.patch({ kategori: undefined, tur: undefined })">Hepsi</button>
        </template>
      </FilterPanel>
    </span>
  </h1>
</template>

<style scoped>
.sentence {
  font-family: var(--display);
  font-stretch: 76%;
  font-weight: 800;
  font-size: clamp(2.5rem, 8.4vw, 6.4rem);
  line-height: 0.98;
  letter-spacing: -0.025em;
  text-wrap: balance;
}
.part { position: relative; display: inline-block; }
.slot {
  display: inline-flex;
  align-items: baseline;
  gap: 0.12em;
  text-align: left;
  color: var(--bilet);
  /* A dotted rule, like the tear line on a ticket. */
  text-decoration: underline dotted var(--isik);
  text-decoration-thickness: 0.055em;
  text-underline-offset: 0.13em;
  transition: color 0.18s var(--ease);
}
.slot:hover, .slot[aria-expanded='true'] { color: var(--isik); }
.caret { font-size: 0.34em; align-self: center; color: var(--isik); transition: transform 0.2s var(--ease); }
.slot[aria-expanded='true'] .caret { transform: rotate(180deg); }
.clear { min-height: 44px; padding: 0 6px; color: var(--soluk); text-decoration: underline; text-underline-offset: 3px; }
.clear:hover { color: var(--bilet); }

@media (max-width: 720px) {
  .sentence { font-size: clamp(2.1rem, 10.4vw, 3rem); }
}
</style>
