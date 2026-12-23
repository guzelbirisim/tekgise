<script setup lang="ts">
// On a phone the system's own share menu; with a mouse the link is copied, which is what people do there.
const props = defineProps<{ title: string, text?: string, path: string }>()
const site = useRuntimeConfig().public.siteUrl
const copied = ref(false)

async function share() {
  const url = site + props.path
  if ('share' in navigator && window.matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: props.title, text: props.text || props.title, url }); return }
    catch (e: any) { if (e?.name === 'AbortError') return }
  }
  try {
    await navigator.clipboard.writeText(url)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2500)
  }
  catch { window.prompt('Bağlantıyı kopyala:', url) }
}
</script>

<template>
  <button type="button" class="chip" @click="share">
    <Icon :name="copied ? 'ph:check-bold' : 'ph:share-network-bold'" />
    <span aria-live="polite">{{ copied ? 'Bağlantı kopyalandı' : 'Paylaş' }}</span>
  </button>
</template>
