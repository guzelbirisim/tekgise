<script setup lang="ts">
// Narrows a long list on the page itself.
const text = defineModel<string>({ required: true })
defineProps<{ label: string }>()
</script>

<template>
  <label class="f-search find">
    <Icon name="ph:magnifying-glass-bold" />
    <input v-model="text" type="search" :placeholder="label" :aria-label="label" autocomplete="off" spellcheck="false">
  </label>
</template>

<style scoped>
input::placeholder { color: var(--soluk); }
.find { width: min(100%, 440px); margin: 0; background: var(--gece-2); }
</style>
