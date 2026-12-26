<script setup lang="ts">
// What a page shows when there is nothing to show: a ticket torn at the stub, why, and where to go instead (the slot).
defineProps<{ stub: string, title: string, text: string }>()
</script>

<template>
  <main class="wrap torn">
    <div class="ticket">
      <div class="body"><h1>{{ title }}</h1></div>
      <p class="stub tabular" aria-hidden="true">{{ stub }}</p>
    </div>
    <p class="text">{{ text }}</p>
    <div class="actions"><slot /></div>
  </main>
</template>

<style scoped>
.torn { display: grid; align-content: center; justify-items: start; gap: 22px; min-height: 68vh; padding-block: clamp(36px, 7vw, 88px); }
.ticket { display: flex; align-items: stretch; width: min(100%, 780px); margin-bottom: 14px; color: var(--murekkep); }
.body, .stub { background: var(--bilet); }
.body {
  --tear: polygon(0 0, calc(100% - 7px) 0, 100% 9%, calc(100% - 8px) 19%, calc(100% - 2px) 31%, calc(100% - 9px) 42%, calc(100% - 1px) 55%, calc(100% - 8px) 66%, calc(100% - 3px) 78%, calc(100% - 9px) 90%, calc(100% - 2px) 100%, 0 100%);
  flex: 1; min-width: 0; display: flex; align-items: flex-end;
  min-height: clamp(170px, 27vw, 270px);
  padding: clamp(18px, 3.4vw, 34px); padding-right: clamp(26px, 4vw, 44px);
  border-radius: 14px 0 0 14px;
  clip-path: var(--tear);
}
h1 { font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: clamp(2rem, 6.6vw, 4.4rem); line-height: 0.98; letter-spacing: -0.025em; text-wrap: balance; overflow-wrap: anywhere; }
.stub {
  flex: none; display: grid; place-items: center;
  width: clamp(74px, 15vw, 128px); margin-left: clamp(5px, 1.2vw, 12px);
  border-radius: 0 14px 14px 0;
  clip-path: polygon(7px 0, 100% 0, 100% 100%, 5px 100%, 0 90%, 6px 78%, 1px 66%, 8px 55%, 0 42%, 7px 31%, 1px 19%, 8px 9%);
  transform: translateY(12px) rotate(5deg); transform-origin: 0 100%;
  writing-mode: vertical-rl;
  font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: clamp(2.4rem, 7vw, 4.6rem); line-height: 1; letter-spacing: -0.02em;
}
.text { max-width: 54ch; color: var(--soluk); font-size: 1.05rem; }
.actions { display: flex; flex-wrap: wrap; gap: 10px; }
</style>
