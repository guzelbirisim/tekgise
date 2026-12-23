<script setup lang="ts">
// Turns a set of filters into an alert, or removes the alert if it already exists.
const props = defineProps<{ label: string, query: Record<string, unknown>, link: string, compact?: boolean }>()

const alerts = useAlerts()
const busy = ref(false)
const problem = ref('')
const existing = computed(() => alerts.find(props.query))
const canWatch = computed(() => Object.keys(alertQueryOf(props.query)).length > 0)

async function toggle() {
  busy.value = true
  problem.value = ''
  try {
    if (existing.value) await alerts.remove(existing.value.id)
    else await alerts.create(props.label, props.query, props.link)
  }
  catch (e: any) { problem.value = e?.data?.message ?? 'Bağlantı kurulamadı. Yeniden dene.' }
  finally { busy.value = false }
}
</script>

<template>
  <button
    class="chip follow" :class="{ small: compact }" :aria-pressed="!!existing" :disabled="busy || !canWatch"
    :aria-label="existing ? 'Alarm kurulu' : 'Alarm kur'"
    :title="problem || (canWatch ? 'Bu aramaya yeni etkinlik eklenince Alarmlar sayfasında görünür' : 'Alarm için bir şehir, kategori veya arama seç')"
    @click="toggle"
  >
    <Icon :name="existing ? 'ph:bell-ringing-fill' : 'ph:bell-bold'" />
    <span class="label" role="status">{{ problem || (existing ? 'Alarm kurulu' : 'Alarm kur') }}</span>
  </button>
</template>

<style scoped>
.follow { border-color: var(--isik); color: var(--isik); }
.follow[aria-pressed='true'] { background: var(--isik); border-color: var(--isik); color: var(--murekkep); }
.follow.small { min-height: 36px; padding: 0 12px; font-size: 0.88rem; }
</style>
