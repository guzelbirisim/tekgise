<script setup lang="ts">
// Real links to the pages before and after; a plain click on "more" adds to the list in place.
const props = defineProps<{ first: number, last: number, pages: number, left: number, loading: boolean }>()
const emit = defineEmits<{ more: [] }>()
const route = useRoute()
const router = useRouter()
const to = (page: number) => router.resolve({ path: route.path, query: { ...route.query, sayfa: page > 1 ? String(page) : undefined } }).href
</script>

<template>
  <nav v-if="props.first > 1 || props.last < props.pages" class="pager" aria-label="Sayfalar">
    <NuxtLink v-if="first > 1" :to="to(first - 1)" class="chip load quiet">Önceki sayfa</NuxtLink>
    <a v-if="last < pages" :href="to(last + 1)" class="chip load" :aria-busy="loading" @click.exact.prevent="loading || emit('more')">
      {{ loading ? 'Yükleniyor…' : `Daha fazla göster (${left.toLocaleString('tr-TR')} kaldı)` }}
    </a>
  </nav>
</template>

<style scoped>
.pager { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; padding-top: 44px; }
.load { min-height: 48px; padding: 0 24px; border-color: var(--isik); color: var(--isik); }
.quiet { border-color: var(--gece-3); color: var(--soluk); }
</style>
