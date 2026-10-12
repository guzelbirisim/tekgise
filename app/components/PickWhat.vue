<script setup lang="ts">
interface Facet { value: string | null, count: number }
const props = defineProps<{ cats: Facet[], subs?: Facet[] }>()

const f = useFilters()
const count = computed(() => new Map(props.cats.map(c => [c.value!, c.count])))
const only = computed(() => (f.state.value.cats.length === 1 ? categoryOf(f.state.value.cats[0]!) : null))
const subList = computed(() => {
  if (!only.value || !props.subs) return []
  const counts = new Map(props.subs.map(s => [s.value!, s.count]))
  return Object.entries(only.value.subs).map(([id, label]) => ({ id, label, count: counts.get(`${only.value!.id}/${id}`) ?? 0 })).filter(s => s.count || f.state.value.subs.includes(s.id))
})
</script>

<template>
  <div>
    <ul class="f-checks">
      <li v-for="c in CATEGORY_LIST" :key="c.id">
        <label :class="{ none: !count.get(c.id) }">
          <input type="checkbox" :checked="f.state.value.cats.includes(c.id)" @change="f.toggleCat(c.id)">
          <Icon :name="c.icon" class="ico" :style="{ color: `hsl(${c.hue} 85% 70%)` }" />
          <span class="name">{{ c.label }}</span>
          <span class="n tabular">{{ count.get(c.id) ?? 0 }}</span>
        </label>
      </li>
    </ul>
    <template v-if="subList.length">
      <h4 class="f-sub">{{ only!.label }} türü</h4>
      <div class="f-chips">
        <button v-for="s in subList" :key="s.id" class="chip small" :aria-pressed="f.state.value.subs.includes(s.id)" @click="f.toggleSub(s.id)">{{ s.label }} <span class="count">{{ s.count }}</span></button>
      </div>
    </template>
  </div>
</template>
