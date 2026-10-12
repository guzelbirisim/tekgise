<script setup lang="ts">
interface Facet { value: string | null, count: number }
const props = defineProps<{ cities: Facet[], sides?: Facet[], districts?: Facet[], limit?: number }>()

const f = useFilters()
const search = ref('')
const all = ref(false)
const count = computed(() => new Map(props.cities.map(c => [c.value!, c.count])))

// Selected cities stay listed even when the other filters leave them with nothing.
const list = computed(() => {
  const names = new Set([...f.state.value.cities, ...props.cities.map(c => c.value!)])
  const needle = search.value.toLocaleLowerCase('tr')
  return [...names].filter(n => n.toLocaleLowerCase('tr').includes(needle))
    .sort((a, b) => Number(f.state.value.cities.includes(b)) - Number(f.state.value.cities.includes(a)) || (count.value.get(b) ?? 0) - (count.value.get(a) ?? 0) || a.localeCompare(b, 'tr'))
})
const shown = computed(() => (props.limit && !all.value && !search.value ? list.value.slice(0, props.limit) : list.value))
</script>

<template>
  <div>
    <label class="f-search">
      <Icon name="ph:magnifying-glass-bold" />
      <input v-model="search" type="search" placeholder="Şehir ara" autocomplete="off" enterkeyhint="search">
    </label>
    <ul class="f-checks">
      <li v-for="c in shown" :key="c">
        <label :class="{ none: !count.get(c) }">
          <input type="checkbox" :checked="f.state.value.cities.includes(c)" @change="f.toggleCity(c)">
          <span class="name">{{ c }}</span>
          <span class="n tabular">{{ count.get(c) ?? 0 }}</span>
        </label>
      </li>
      <li v-if="!list.length" class="f-empty">"{{ search }}" adında bir şehir yok.</li>
    </ul>
    <button v-if="limit && !all && !search && list.length > limit" class="f-more" @click="all = true">Tüm {{ list.length }} şehri göster</button>

    <template v-if="sides?.length">
      <h4 class="f-sub">İstanbul'da nerede?</h4>
      <div class="f-chips">
        <button v-for="s in sides" :key="s.value!" class="chip small" :aria-pressed="f.state.value.side === s.value" @click="f.setSide(s.value!)">{{ s.value }} yakası <span class="count">{{ s.count }}</span></button>
        <button v-for="d in districts ?? []" :key="d.value!" class="chip small" :aria-pressed="f.state.value.districts.includes(d.value!)" @click="f.toggleDistrict(d.value!)">{{ d.value }} <span class="count">{{ d.count }}</span></button>
      </div>
    </template>
  </div>
</template>
