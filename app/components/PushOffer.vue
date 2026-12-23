<script setup lang="ts">
const { open, decline } = usePushOffer()
const push = usePush()
// Only where one tap is enough: not when notifications are already on, blocked or impossible in this browser.
const shown = computed(() => open.value && push.state.value === 'off')
async function accept() {
  await push.enable()
  if (push.state.value === 'on') open.value = false
}
</script>

<template>
  <Transition name="offer">
    <section v-if="shown" class="offer" aria-label="Bildirim teklifi">
      <Icon name="ph:bell-ringing-fill" class="ico" />
      <div class="text" role="status">
        <strong>Kaydedildi. Fiyatı düşerse haber verelim mi?</strong>
        <p>Bilet tükenirse ya da yeniden satışa çıkarsa da bildiririz.</p>
        <p v-if="push.problem.value" class="problem" role="alert">{{ push.problem.value }}</p>
      </div>
      <div class="actions">
        <button type="button" class="chip is-on" :disabled="push.busy.value" @click="accept()">Haber ver</button>
        <button type="button" class="chip" @click="decline()">Şimdi değil</button>
      </div>
    </section>
  </Transition>
</template>

<style scoped>
.offer { position: fixed; z-index: 65; left: 50%; bottom: calc(16px + env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; width: min(620px, calc(100% - 2 * var(--gutter))); padding: 16px 18px; border-radius: var(--radius); background: var(--gece-2); border: 1px solid var(--isik); box-shadow: 0 12px 36px rgb(8 5 24 / 0.55); }
.ico { flex: none; font-size: 1.6rem; color: var(--isik); }
.text { flex: 1; min-width: 200px; }
.text p { margin-top: 2px; font-size: 0.88rem; color: var(--soluk); }
.text .problem { color: var(--tukendi); }
.actions { display: flex; gap: 8px; }
.offer-enter-active, .offer-leave-active { transition: opacity 0.25s var(--ease), transform 0.25s var(--ease); }
.offer-enter-from, .offer-leave-to { opacity: 0; transform: translate(-50%, 12px); }
@media (prefers-reduced-motion: reduce) { .offer-enter-active, .offer-leave-active { transition: none; } }
</style>
