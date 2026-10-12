<script setup lang="ts">
// Grey stand-ins the size and shape of event cards, shown while a list is on its way.
withDefaults(defineProps<{ count?: number, heading?: boolean }>(), { count: 10, heading: false })
</script>

<template>
  <div class="skeleton" aria-hidden="true">
    <div v-if="heading" class="bone heading" />
    <div class="grid">
      <div v-for="n in count" :key="n" class="card">
        <div class="bone poster" />
        <div class="bone line wide" />
        <div class="bone line" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.skeleton { padding-top: clamp(26px, 4vw, 44px); }
.heading { width: min(280px, 60%); height: 34px; margin-bottom: 18px; border-radius: 10px; }
.poster { aspect-ratio: 5 / 6; border-radius: var(--radius); }
.line { height: 14px; margin-top: 12px; width: 55%; border-radius: 7px; }
.line.wide { width: 85%; height: 18px; margin-top: 16px; }
</style>
