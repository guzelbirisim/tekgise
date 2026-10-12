<script setup lang="ts">
// Price ceiling, sellers and the on/off options. `part` picks which group to render.
interface Facet { value: string | null, count: number }
const props = defineProps<{ sellers: Facet[], part: 'price' | 'sellers' | 'options' }>()

const f = useFilters()
const PRICE_STEPS = [250, 500, 750, 1000, 1500, 2500, 5000]
const sellerCount = computed(() => new Map(props.sellers.map(s => [s.value!, s.count])))
// Sellers with nothing to offer under the current filters are left out, unless one is already ticked.
const sellerList = computed(() => Object.entries(SELLER_NAMES).filter(([id]) => sellerCount.value.get(id) || f.state.value.sellers.includes(id)))
</script>

<template>
  <div v-if="part === 'price'" class="f-chips">
    <button v-for="p in PRICE_STEPS" :key="p" class="chip small tabular" :aria-pressed="f.state.value.priceMax === p" @click="f.patch({ fiyat: f.state.value.priceMax === p ? undefined : String(p) })">{{ lira(p) }} altı</button>
  </div>
  <ul v-else-if="part === 'sellers'" class="f-checks">
    <li v-for="[id, name] in sellerList" :key="id">
      <label>
        <input type="checkbox" :checked="f.state.value.sellers.includes(id)" @change="f.toggleSeller(id)">
        <span class="name">{{ name }}</span>
        <span class="n tabular">{{ sellerCount.get(id) ?? 0 }}</span>
      </label>
    </li>
  </ul>
  <ul v-else class="f-checks">
    <li><label><input type="checkbox" :checked="f.state.value.multi" @change="f.patch({ coklu: f.state.value.multi ? undefined : '1' })"><span class="name">Yalnızca birden fazla satıcıda olanlar</span></label></li>
    <li><label><input type="checkbox" :checked="f.state.value.saving" @change="f.patch({ ucuz: f.state.value.saving ? undefined : '1' })"><span class="name">Yalnızca satıcılar arasında fiyat farkı olanlar</span></label></li>
    <li><label><input type="checkbox" :checked="f.state.value.showSoldOut" @change="f.patch({ tukenen: f.state.value.showSoldOut ? undefined : '1' })"><span class="name">Tükenenleri de göster</span></label></li>
    <li><label><input type="checkbox" :checked="f.state.value.allOngoing" @change="f.patch({ surekli: f.state.value.allOngoing ? undefined : 'hepsi' })"><span class="name">Her gün açık yerleri (müze, tema parkı) günlere kat</span></label></li>
  </ul>
</template>
