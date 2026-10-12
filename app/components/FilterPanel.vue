<script setup lang="ts">
// A panel that drops under its trigger on desktop and rises as a sheet from the bottom on phones.
const props = defineProps<{ title: string, open: boolean, done?: string, align?: 'left' | 'right', full?: boolean }>()
// On a phone the sheet is moved to the end of the page: a sticky or blurred ancestor would otherwise trap it.
const mobile = useIsMobile()
const emit = defineEmits<{ close: [] }>()

const panel = ref<HTMLElement>()

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

watch(() => props.open, async (open) => {
  if (!import.meta.client) return
  document.documentElement.classList.toggle('sheet-open', open && window.matchMedia('(max-width: 720px)').matches)
  if (open) {
    window.addEventListener('keydown', onKey)
    await nextTick()
    panel.value?.focus({ preventScroll: true })
  }
  else {
    window.removeEventListener('keydown', onKey)
  }
})
onBeforeUnmount(() => {
  if (!import.meta.client) return
  window.removeEventListener('keydown', onKey)
  document.documentElement.classList.remove('sheet-open')
})
</script>

<template>
  <Teleport to="body" :disabled="!mobile">
  <Transition name="panel">
    <div v-if="open" class="layer" :class="[align ?? 'left', { full }]">
      <div class="backdrop" @click="emit('close')" />
      <section ref="panel" class="panel" role="dialog" :aria-label="title" tabindex="-1">
        <span class="grip" aria-hidden="true" />
        <header>
          <h2>{{ title }}</h2>
          <button class="x" aria-label="Kapat" @click="emit('close')"><Icon name="ph:x-bold" /></button>
        </header>
        <div class="body"><slot /></div>
        <footer>
          <slot name="footer" />
          <button class="done" @click="emit('close')">{{ done ?? 'Tamam' }}</button>
        </footer>
      </section>
    </div>
  </Transition>
  </Teleport>
</template>

<style scoped>
.layer { position: absolute; top: calc(100% + 10px); left: 0; z-index: 40; }
.layer.right { left: auto; right: 0; }
.backdrop { position: fixed; inset: 0; }
.panel {
  position: relative;
  width: min(420px, calc(100vw - 2 * var(--gutter)));
  max-height: min(560px, 70vh);
  display: flex;
  flex-direction: column;
  background: var(--gece-2);
  border: 1px solid var(--gece-3);
  border-radius: 18px;
  box-shadow: 0 24px 60px rgb(8 5 24 / 0.6);
  font-family: var(--body);
  font-size: 1rem;
  font-weight: 400;
  letter-spacing: 0;
  line-height: 1.45;
  text-align: left;
  color: var(--bilet);
  outline: none;
}
header { display: flex; align-items: center; justify-content: space-between; padding: 16px 18px 6px; }
h2 { font-family: var(--display); font-stretch: 88%; font-weight: 700; font-size: 1.15rem; }
.x { display: grid; place-items: center; width: 40px; height: 40px; margin-right: -8px; border-radius: 50%; color: var(--soluk); }
.x:hover { background: var(--gece-3); color: var(--bilet); }
.body { padding: 8px 18px 14px; overflow-y: auto; overscroll-behavior: contain; }
footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 18px; border-top: 1px solid var(--gece-3); }
.done {
  margin-left: auto;
  min-height: 44px;
  padding: 0 20px;
  border-radius: 999px;
  background: var(--isik);
  color: var(--murekkep);
  font-weight: 700;
}

.grip { display: none; }
.panel-enter-active, .panel-leave-active { transition: opacity 0.18s var(--ease); }
.panel-enter-active .panel, .panel-leave-active .panel { transition: transform 0.22s var(--ease); }
.panel-enter-from, .panel-leave-to { opacity: 0; }
.panel-enter-from .panel, .panel-leave-to .panel { transform: translateY(-6px); }

@media (max-width: 720px) {
  .layer, .layer.right { position: fixed; inset: 0; top: 0; z-index: 60; display: flex; align-items: flex-end; }
  .backdrop { background: rgb(8 5 24 / 0.66); backdrop-filter: blur(3px); }
  .panel {
    width: 100%;
    max-height: 84dvh;
    border-radius: 22px 22px 0 0;
    border-width: 1px 0 0;
    padding-bottom: env(safe-area-inset-bottom);
  }
  .panel-enter-from .panel, .panel-leave-to .panel { transform: translateY(40%); }
  .full .panel { height: 92dvh; max-height: 92dvh; }
  .grip { display: block; width: 44px; height: 4px; margin: 8px auto -4px; border-radius: 2px; background: var(--gece-3); }
  .done { flex: 1; }
}
</style>

<style>
html.sheet-open { overflow: hidden; }
</style>
