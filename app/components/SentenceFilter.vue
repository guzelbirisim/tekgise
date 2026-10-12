<script setup lang="ts">
// The headline is the filter: "Bu hafta sonu İstanbul ve İzmir'de konser". Each underlined part opens its own panel.
interface Facet { value: string | null, count: number }
const props = defineProps<{ cities: Facet[], cats: Facet[], total: number }>()

const f = useFilters()
const open = ref<'when' | 'where' | 'what' | null>(null)
const citySearch = ref('')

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

const cityCount = computed(() => new Map(props.cities.map(c => [c.value!, c.count])))
const catCount = computed(() => new Map(props.cats.map(c => [c.value!, c.count])))

// Selected cities stay listed even when the other filters leave them with nothing.
const cityList = computed(() => {
  const names = new Set([...f.state.value.cities, ...props.cities.map(c => c.value!)])
  const needle = citySearch.value.toLocaleLowerCase('tr')
  return [...names].filter(n => n.toLocaleLowerCase('tr').includes(needle))
    .sort((a, b) => (cityCount.value.get(b) ?? 0) - (cityCount.value.get(a) ?? 0) || a.localeCompare(b, 'tr'))
})
const popular = computed(() => props.cities.slice(0, 6).map(c => c.value!))

const from = computed({ get: () => f.range.value?.from ?? '', set: v => v && f.setRange(v, f.range.value && f.range.value.to >= v ? f.range.value.to : v) })
const to = computed({ get: () => f.range.value?.to ?? '', set: v => v && f.setRange(f.range.value && f.range.value.from <= v ? f.range.value.from : v, v) })

const toggle = (which: 'when' | 'where' | 'what') => { open.value = open.value === which ? null : which }
const showLabel = computed(() => `${props.total.toLocaleString('tr-TR')} etkinliği göster`)
</script>

<template>
  <h1 class="sentence">
    <span class="part">
      <button class="slot" :aria-expanded="open === 'when'" @click="toggle('when')">{{ whenText }}<Icon name="ph:caret-down-bold" class="caret" /></button>
      <FilterPanel title="Ne zaman?" :open="open === 'when'" :done="showLabel" @close="open = null">
        <div class="chips">
          <button v-for="p in PRESETS" :key="p.id" class="chip" :aria-pressed="f.state.value.preset === p.id" @click="f.setPreset(p.id)">{{ p.label }}</button>
          <button class="chip" :aria-pressed="!f.range.value" @click="f.clearDates()">Tüm tarihler</button>
        </div>
        <div class="dates">
          <label>Başlangıç<input v-model="from" type="date" :min="todayIso()"></label>
          <label>Bitiş<input v-model="to" type="date" :min="from || todayIso()"></label>
        </div>
      </FilterPanel>
    </span>
    {{ ' ' }}
    <span class="part">
      <button class="slot" :aria-expanded="open === 'where'" @click="toggle('where')">{{ whereText }}<Icon name="ph:caret-down-bold" class="caret" /></button>
      <FilterPanel title="Hangi şehirlerde?" :open="open === 'where'" :done="showLabel" @close="open = null">
        <label class="search">
          <Icon name="ph:magnifying-glass-bold" />
          <input v-model="citySearch" type="search" placeholder="Şehir ara" autocomplete="off">
        </label>
        <div v-if="!citySearch" class="chips">
          <button v-for="c in popular" :key="c" class="chip" :aria-pressed="f.state.value.cities.includes(c)" @click="f.toggleCity(c)">{{ c }}</button>
        </div>
        <ul class="checks">
          <li v-for="c in cityList" :key="c">
            <label :class="{ none: !cityCount.get(c) }">
              <input type="checkbox" :checked="f.state.value.cities.includes(c)" @change="f.toggleCity(c)">
              <span class="name">{{ c }}</span>
              <span class="n tabular">{{ cityCount.get(c) ?? 0 }}</span>
            </label>
          </li>
          <li v-if="!cityList.length" class="empty">"{{ citySearch }}" adında bir şehir yok.</li>
        </ul>
        <template #footer>
          <button v-if="f.state.value.cities.length" class="clear" @click="f.setCities([])">Tüm Türkiye</button>
        </template>
      </FilterPanel>
    </span>
    {{ ' ' }}
    <span class="part">
      <button class="slot" :aria-expanded="open === 'what'" @click="toggle('what')">{{ whatText }}<Icon name="ph:caret-down-bold" class="caret" /></button>
      <FilterPanel title="Ne tür etkinlik?" :open="open === 'what'" :done="showLabel" align="right" @close="open = null">
        <ul class="checks">
          <li v-for="c in CATEGORY_LIST" :key="c.id">
            <label :class="{ none: !catCount.get(c.id) }">
              <input type="checkbox" :checked="f.state.value.cats.includes(c.id)" @change="f.toggleCat(c.id)">
              <Icon :name="c.icon" class="ico" :style="{ color: `hsl(${c.hue} 85% 70%)` }" />
              <span class="name">{{ c.label }}</span>
              <span class="n tabular">{{ catCount.get(c.id) ?? 0 }}</span>
            </label>
          </li>
        </ul>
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

.chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }

.dates { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.dates label { display: grid; gap: 6px; font-size: 0.82rem; color: var(--soluk); }
.dates input, .search {
  min-height: 46px;
  padding: 0 12px;
  border-radius: 12px;
  border: 1px solid var(--gece-3);
  background: var(--gece);
  color-scheme: dark;
}
.search { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; color: var(--soluk); }
.search input { flex: 1; min-width: 0; background: none; border: 0; outline: 0; color: var(--bilet); }
.search:focus-within { border-color: var(--isik); }

.checks { list-style: none; margin: 0; padding: 0; }
.checks label {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 46px;
  padding: 0 8px;
  margin-inline: -8px;
  border-radius: 10px;
  cursor: pointer;
}
.checks label:hover { background: var(--gece-3); }
.checks input { width: 20px; height: 20px; accent-color: var(--isik); }
.checks .name { flex: 1; }
.checks .n { font-size: 0.86rem; color: var(--soluk); }
.checks .none { color: var(--soluk); }
.checks .ico { font-size: 1.25rem; }
.empty { padding: 14px 0; color: var(--soluk); }
.clear { min-height: 44px; padding: 0 6px; color: var(--soluk); text-decoration: underline; text-underline-offset: 3px; }
.clear:hover { color: var(--bilet); }
</style>
