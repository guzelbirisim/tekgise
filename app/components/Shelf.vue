<script setup lang="ts">
import type { CardEvent } from '~/components/EventCard.vue'

defineProps<{ title: string, note?: string, events: CardEvent[], to?: object | string, hideCity?: boolean }>()
</script>

<template>
  <section v-if="events.length" class="shelf">
    <header>
      <h2>{{ title }}</h2>
      <p v-if="note">{{ note }}</p>
      <NuxtLink v-if="to" :to="to" class="all">Tümünü gör</NuxtLink>
    </header>
    <div class="rail row">
      <EventCard v-for="e in events" :key="e.id" :event="e" show-day :hide-city="hideCity" class="item" />
    </div>
  </section>
</template>

<style scoped>
.shelf { padding-top: clamp(22px, 3.4vw, 38px); }
header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; margin-bottom: 14px; }
h2 { font-family: var(--display); font-stretch: 80%; font-weight: 800; font-size: clamp(1.4rem, 3vw, 2rem); letter-spacing: -0.02em; line-height: 1.05; }
header p { color: var(--soluk); font-size: 0.9rem; }
.all { margin-left: auto; color: var(--isik); font-weight: 600; font-size: 0.92rem; text-decoration: underline; text-underline-offset: 3px; }
.row { gap: clamp(12px, 1.6vw, 22px); padding-bottom: 6px; scroll-snap-type: x proximity; }
.item { flex: none; width: clamp(150px, 42vw, 216px); scroll-snap-align: start; }
</style>
