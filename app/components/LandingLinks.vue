<script setup lang="ts">
// Plain links to the neighbouring city and category pages. The filters above are buttons, which a crawler cannot follow.
interface Facet { value: string | null, count: number }
const props = defineProps<{ city: string | null, cat: string | null, cities: Facet[], cats: Facet[] }>()

const ENOUGH = 5
const links = (facets: Facet[], make: (value: string) => [string | null, string | null], current: string | null) => facets
  .filter(f => f.value && f.value !== current && f.value !== 'diger' && f.count >= ENOUGH).slice(0, 24)
  .map(f => ({ to: landingPath(...make(f.value!)), label: landingName(...make(f.value!)) }))
const groups = computed(() => [
  { title: props.city ? `${locative(props.city)} başka neler var?` : 'Türlere göre', links: links(props.cats, v => [props.city, v], props.cat) },
  { title: 'Şehirlere göre', links: links(props.cities, v => [v, props.cat], props.city) },
].filter(g => g.links.length))
</script>

<template>
  <nav v-if="groups.length" class="landing" aria-label="Şehirler ve türler">
    <section v-for="g in groups" :key="g.title">
      <h2>{{ g.title }}</h2>
      <ul><li v-for="l in g.links" :key="l.to"><NuxtLink :to="l.to" :prefetch="false">{{ l.label }}</NuxtLink></li></ul>
    </section>
  </nav>
</template>

<style scoped>
.landing { display: grid; gap: 28px; margin-top: 64px; padding-top: 32px; border-top: 1px solid rgb(51 43 92 / 0.6); }
.landing h2 { margin-bottom: 10px; font-size: 0.94rem; font-weight: 600; color: var(--soluk); }
.landing ul { display: flex; flex-wrap: wrap; gap: 4px 20px; margin: 0; padding: 0; list-style: none; }
.landing a { display: inline-flex; align-items: center; min-height: 32px; font-size: 0.9rem; }
.landing a:hover { color: var(--isik); text-decoration: underline; text-underline-offset: 3px; }
</style>
