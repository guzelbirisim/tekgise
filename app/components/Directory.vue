<script setup lang="ts">
// Every venue or artist as a plain link, under headings.
defineProps<{ title: string, lead: string, groups: { name: string, links: { to: string, label: string, count: number }[] }[] }>()
</script>

<template>
  <main class="wrap page">
    <h1>{{ title }}</h1>
    <p class="lead">{{ lead }}</p>
    <section v-for="g in groups" :key="g.name">
      <h2>{{ g.name }}</h2>
      <ul><li v-for="l in g.links" :key="l.to"><NuxtLink :to="l.to" :prefetch="false">{{ l.label }}</NuxtLink> <small class="tabular">{{ l.count }}</small></li></ul>
    </section>
  </main>
</template>

<style scoped>
.page { padding-top: clamp(28px, 6vw, 72px); min-height: 70vh; }
h1 { font-family: var(--display); font-stretch: 78%; font-weight: 800; font-size: clamp(2.1rem, 6vw, 4rem); line-height: 1; letter-spacing: -0.025em; }
.lead { margin-top: 14px; max-width: 62ch; color: var(--soluk); }
section { margin-top: 36px; }
h2 { margin-bottom: 10px; font-family: var(--display); font-stretch: 82%; font-weight: 800; font-size: 1.4rem; }
ul { margin: 0; padding: 0; list-style: none; columns: 260px; column-gap: 28px; }
li { break-inside: avoid; }
a { display: inline-block; padding: 5px 0; }
a:hover { color: var(--isik); text-decoration: underline; text-underline-offset: 3px; }
small { color: var(--soluk); }
</style>
