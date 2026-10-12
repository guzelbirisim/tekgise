<script setup lang="ts">
const f = useFilters()
const from = computed({ get: () => f.range.value?.from ?? '', set: v => v && f.setRange(v, f.range.value && f.range.value.to >= v ? f.range.value.to : v) })
const to = computed({ get: () => f.range.value?.to ?? '', set: v => v && f.setRange(f.range.value && f.range.value.from <= v ? f.range.value.from : v, v) })
</script>

<template>
  <div>
    <div class="f-chips">
      <button v-for="p in PRESETS" :key="p.id" class="chip" :aria-pressed="f.state.value.preset === p.id" @click="f.setPreset(p.id)">{{ p.label }}</button>
      <button class="chip" :aria-pressed="!f.range.value" @click="f.clearDates()">Tüm tarihler</button>
    </div>
    <div class="f-dates">
      <label>Başlangıç<input v-model="from" type="date" :min="todayIso()"></label>
      <label>Bitiş<input v-model="to" type="date" :min="from || todayIso()"></label>
    </div>
  </div>
</template>
