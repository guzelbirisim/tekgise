<script setup lang="ts">
// Cities, with İstanbul's sides and districts tucked under İstanbul. The search box finds districts too.
interface Facet { value: string | null, count: number }
const props = defineProps<{ cities: Facet[], sides?: Facet[], districts?: Facet[], limit?: number }>()

const f = useFilters()
const search = ref('')
const all = ref(false)
const districtsOpen = ref(false)
const count = computed(() => new Map(props.cities.map(c => [c.value!, c.count])))
const needle = computed(() => search.value.trim().toLocaleLowerCase('tr'))

// Selected cities stay listed even when the other filters leave them with nothing.
const list = computed(() => {
  const names = new Set([...f.state.value.cities, ...props.cities.map(c => c.value!)])
  return [...names].filter(n => n.toLocaleLowerCase('tr').includes(needle.value))
    .sort((a, b) => Number(f.state.value.cities.includes(b)) - Number(f.state.value.cities.includes(a)) || (count.value.get(b) ?? 0) - (count.value.get(a) ?? 0) || a.localeCompare(b, 'tr'))
})
const shown = computed(() => (props.limit && !all.value && !needle.value ? list.value.slice(0, props.limit) : list.value))

const sideCount = computed(() => new Map((props.sides ?? []).map(s => [s.value!, s.count])))
const districtCount = computed(() => new Map((props.districts ?? []).map(d => [d.value!, d.count])))
// Districts with events, plus any already chosen, busiest first.
const districtNames = computed(() => [...new Set([...f.state.value.districts, ...(props.districts ?? []).map(d => d.value!)])]
  .sort((a, b) => (districtCount.value.get(b) ?? 0) - (districtCount.value.get(a) ?? 0) || a.localeCompare(b, 'tr')))
const groups = computed(() => SIDES.map(side => ({ side, names: districtNames.value.filter(n => sideOfDistrict(n) === side) })).filter(g => g.names.length || sideCount.value.get(g.side)))
const hasIstanbul = computed(() => !!props.sides?.length)
const showDistricts = computed(() => districtsOpen.value || f.istanbulOnly.value || !!f.state.value.side || !!f.state.value.districts.length)
const districtHits = computed(() => (needle.value ? districtNames.value.filter(n => n.toLocaleLowerCase('tr').includes(needle.value)) : []))
</script>

<template>
  <div>
    <label class="f-search">
      <Icon name="ph:magnifying-glass-bold" />
      <input v-model="search" type="search" placeholder="Şehir ya da İstanbul'da ilçe ara" autocomplete="off" enterkeyhint="search">
    </label>
    <ul class="f-checks">
      <li v-for="c in shown" :key="c">
        <label :class="{ none: !count.get(c) }">
          <input type="checkbox" :checked="f.state.value.cities.includes(c)" @change="f.toggleCity(c)">
          <span class="name">{{ c }}</span>
          <span class="n tabular">{{ count.get(c) ?? 0 }}</span>
        </label>
        <div v-if="c === 'İstanbul' && hasIstanbul && !needle" class="ist" role="group" aria-label="İstanbul'da nerede?">
          <div class="f-chips">
            <button v-for="g in groups" :key="g.side" class="chip small" :aria-pressed="f.state.value.side === g.side" @click="f.setSide(g.side)">
              {{ g.side }} yakası <span class="count">{{ sideCount.get(g.side) ?? 0 }}</span>
            </button>
            <button v-if="!showDistricts" class="chip small open" :aria-expanded="false" @click="districtsOpen = true">
              İlçeler <Icon name="ph:caret-down-bold" />
            </button>
          </div>
          <template v-if="showDistricts">
            <template v-for="g in groups" :key="g.side">
              <h5 v-if="g.names.length" class="side-title">{{ g.side }} yakası</h5>
              <div class="f-chips">
                <button v-for="d in g.names" :key="d" class="chip small" :aria-pressed="f.state.value.districts.includes(d)" @click="f.toggleDistrict(d)">
                  {{ d }} <span class="count">{{ districtCount.get(d) ?? 0 }}</span>
                </button>
              </div>
            </template>
          </template>
        </div>
      </li>
      <li v-for="d in districtHits" :key="`ilce-${d}`">
        <label :class="{ none: !districtCount.get(d) }">
          <input type="checkbox" :checked="f.state.value.districts.includes(d)" @change="f.toggleDistrict(d)">
          <span class="name">{{ d }} <span class="where">İstanbul, {{ sideOfDistrict(d) }} yakası</span></span>
          <span class="n tabular">{{ districtCount.get(d) ?? 0 }}</span>
        </label>
      </li>
      <li v-if="!list.length && !districtHits.length" class="f-empty">"{{ search }}" adında bir şehir ya da ilçe yok.</li>
    </ul>
    <button v-if="limit && !all && !needle && list.length > limit" class="f-more" @click="all = true">Tüm {{ list.length }} şehri göster</button>
  </div>
</template>

<style scoped>
.ist { margin: 2px 0 12px 34px; }
.side-title { margin: 12px 0 8px; font-size: 0.8rem; font-weight: 600; color: var(--soluk); }
.open { color: var(--soluk); }
.where { margin-left: 6px; font-size: 0.84rem; color: var(--soluk); }
</style>
