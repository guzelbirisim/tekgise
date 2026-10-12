<script setup lang="ts">
// Sellers ship posters in every shape. The image is shown whole over a blurred copy of itself,
// so a wide banner and a tall poster both fill the same frame without being cropped to nonsense.
const props = defineProps<{ src: string | null, cat: string, alt: string, eager?: boolean }>()

const failed = ref(false)
watch(() => props.src, () => { failed.value = false })
const hue = computed(() => categoryOf(props.cat).hue)
</script>

<template>
  <div class="poster" :style="{ '--hue': hue }">
    <template v-if="src && !failed">
      <img class="blur" :src="src" alt="" aria-hidden="true" referrerpolicy="no-referrer" loading="lazy" decoding="async">
      <img class="art" :src="src" :alt="alt" referrerpolicy="no-referrer" :loading="eager ? 'eager' : 'lazy'" decoding="async" @error="failed = true">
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
