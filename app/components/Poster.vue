<script setup lang="ts">
// Sellers ship posters in every shape. The image is shown whole over a blurred copy of itself,
// so a wide banner and a tall poster both fill the same frame without being cropped to nonsense.
const props = defineProps<{ src: string | null, cat: string, alt: string, eager?: boolean, sizes?: string }>()

// The small copy first; if that cannot be had, the seller's own file; then the category's icon.
const whole = ref(false)
const failed = ref(false)
watch(() => props.src, () => { whole.value = failed.value = false })
// Both layers ask for the same file, so it is fetched once.
const image = computed(() => {
  const src = props.src!
  const small = posterSrc(src, 320)
  if (whole.value || small === src) return { src }
  return { src: small, srcset: POSTER_WIDTHS.map(w => `${posterSrc(src, w)} ${w}w`).join(', '), sizes: props.sizes ?? '(max-width: 520px) 46vw, 230px' }
})
function onError() {
  if (whole.value || !image.value.srcset) failed.value = true
  else whole.value = true
}
// An error before the page came alive went unheard.
const art = ref<HTMLImageElement>()
onMounted(() => { if (art.value?.complete && !art.value.naturalWidth && art.value.currentSrc) onError() })
const hue = computed(() => categoryOf(props.cat).hue)
</script>

<template>
  <div class="poster" :style="{ '--hue': hue }">
    <template v-if="src && !failed">
      <img class="blur" v-bind="image" alt="" aria-hidden="true" referrerpolicy="no-referrer" :loading="eager ? 'eager' : 'lazy'" decoding="async">
      <img ref="art" class="art" v-bind="image" :fetchpriority="eager ? 'high' : undefined" :alt="alt" referrerpolicy="no-referrer" :loading="eager ? 'eager' : 'lazy'" decoding="async" @error="onError">
    </template>
    <div v-else class="empty">
      <Icon :name="categoryOf(cat).icon" />
    </div>
    <slot />
  </div>
</template>

<style scoped>
.poster {
  position: relative;
  aspect-ratio: 5 / 6;
  overflow: hidden;
  border-radius: var(--radius);
  background: hsl(var(--hue) 45% 22%);
  isolation: isolate;
}
.blur {
  position: absolute;
  inset: -12%;
  width: 124%;
  height: 124%;
  object-fit: cover;
  filter: blur(26px) saturate(1.7) brightness(0.82);
  z-index: -1;
}
.art {
  width: 100%;
  height: 100%;
  object-fit: contain;
  transition: transform 0.5s var(--ease);
}
.empty {
  display: grid;
  place-items: center;
  height: 100%;
  font-size: 3.4rem;
  color: hsl(var(--hue) 70% 72%);
  background: radial-gradient(circle at 30% 20%, hsl(var(--hue) 60% 34%), hsl(var(--hue) 50% 16%));
}
</style>
