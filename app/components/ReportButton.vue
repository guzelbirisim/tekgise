<script setup lang="ts">
const props = defineProps<{ id: string }>()
const open = ref(false), kind = ref(''), note = ref(''), busy = ref(false), sent = ref(false), problem = ref('')

async function send() {
  busy.value = true
  problem.value = ''
  try {
    await $fetch(`/api/events/${props.id}/report`, { method: 'POST', body: { kind: kind.value, note: note.value } })
    sent.value = true
    open.value = false
  }
  catch (e: any) { problem.value = e?.data?.message ?? 'Gönderilemedi. Bağlantını kontrol edip yeniden dene.' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="report">
    <p v-if="sent" class="thanks" role="status"><Icon name="ph:check-bold" /> Teşekkürler, bakacağız.</p>
    <button v-else type="button" class="toggle" :aria-expanded="open" @click="open = !open"><Icon name="ph:flag-bold" />Hata bildir</button>
    <form v-if="open" @submit.prevent="send">
      <fieldset>
        <legend>Yanlış olan ne?</legend>
        <button v-for="(label, k) in REPORT_LABELS" :key="k" type="button" class="chip small" :aria-pressed="kind === k" @click="kind = String(k)">{{ label }}</button>
      </fieldset>
      <label>Doğrusu ne? <small>{{ kind === 'diger' ? '' : '(istersen)' }}</small>
        <textarea v-model="note" rows="2" maxlength="300" />
      </label>
      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <button type="submit" class="chip is-on" :disabled="busy || !kind || (kind === 'diger' && !note.trim())">Gönder</button>
    </form>
  </div>
</template>

<style scoped>
.report { margin-top: 14px; }
.toggle { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; font-size: 0.88rem; color: var(--soluk); text-decoration: underline; text-underline-offset: 3px; }
.toggle:hover { color: var(--bilet); }
.thanks { display: flex; align-items: center; gap: 6px; font-size: 0.9rem; color: var(--soluk); }
form { display: grid; justify-items: start; gap: 14px; margin-top: 8px; padding: 16px; max-width: 520px; border-radius: var(--radius); background: rgb(33 27 63 / 0.7); border: 1px solid var(--gece-3); }
fieldset { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; border: 0; }
legend { padding: 0; margin-bottom: 8px; font-weight: 600; }
label { display: grid; gap: 6px; width: 100%; font-size: 0.9rem; }
label small { color: var(--soluk); }
textarea { width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--gece-3); background: var(--gece); color: var(--bilet); font: inherit; resize: vertical; }
.problem { font-size: 0.88rem; color: var(--tukendi); }
</style>
