<script setup lang="ts">
// Hand corrections for one event: wrong category, a seller merged in by mistake, or a duplicate the matcher missed.
const props = defineProps<{ id: string, cat: string, sub: string | null, sellers: string }>()

interface Candidate { id: string, title: string, venue: string, sellers: string, nextStart: string, priceMin: number | null }

const open = ref(false)
const busy = ref(false)
const problem = ref('')
const candidates = ref<Candidate[] | null>(null)
const sellers = computed(() => props.sellers.split(',').filter(Boolean))
const category = computed(() => categoryOf(props.cat))

watch(open, async (isOpen) => {
  if (isOpen && !candidates.value) candidates.value = await $fetch<Candidate[]>(`/api/events/${props.id}/candidates`)
})

async function fix(body: Record<string, unknown>) {
  busy.value = true
  problem.value = ''
  try {
    const result = await $fetch<{ id: string | null }>(`/api/events/${props.id}/fix`, { method: 'POST', body })
    // Merging and splitting can change which id this event lives under.
    if (result.id && result.id !== props.id) await navigateTo(`/e/${result.id}`, { replace: true })
    else await refreshNuxtData()
    candidates.value = null
    open.value = false
  }
  catch (e: any) {
    problem.value = e?.data?.message ?? 'Düzeltme kaydedilemedi. Biraz sonra yeniden dene.'
  }
  finally { busy.value = false }
}
</script>

<template>
  <details class="fix" :open="open" @toggle="open = ($event.target as HTMLDetailsElement).open">
    <summary><Icon name="ph:wrench-bold" />Bu sayfada bir yanlışlık mı var?</summary>

    <div class="body" :class="{ busy }">
      <section>
        <h3>Kategori</h3>
        <div class="chips">
          <button v-for="c in CATEGORY_LIST" :key="c.id" class="chip small" :aria-pressed="c.id === cat" :disabled="busy" @click="fix({ action: 'category', cat: c.id, sub: null })">
            <Icon :name="c.icon" />{{ c.label }}
          </button>
        </div>
        <div v-if="Object.keys(category.subs).length" class="chips subs">
          <button v-for="(label, key) in category.subs" :key="key" class="chip small" :aria-pressed="key === sub" :disabled="busy" @click="fix({ action: 'category', cat, sub: key })">{{ label }}</button>
        </div>
      </section>

      <section v-if="sellers.length > 1">
        <h3>Bir satıcı başka bir etkinliği satıyorsa ayır</h3>
        <div class="chips">
          <button v-for="s in sellers" :key="s" class="chip small" :disabled="busy" @click="fix({ action: 'split', source: s })"><Icon name="ph:arrows-split-bold" />{{ SELLER_NAMES[s] }} satışını ayır</button>
        </div>
      </section>

      <section>
        <h3>Aynı etkinlik iki kez görünüyorsa birleştir</h3>
        <p v-if="!candidates" class="note">Yükleniyor…</p>
        <p v-else-if="!candidates.length" class="note">Aynı gün aynı şehirde başka etkinlik yok.</p>
        <ul v-else class="list">
          <li v-for="c in candidates" :key="c.id">
            <span class="what"><strong>{{ c.title }}</strong><small>{{ c.venue }}, {{ timeOf(c.nextStart) }}, {{ c.sellers.split(',').map(s => SELLER_NAMES[s]).join(' + ') }}</small></span>
            <button class="chip small" :disabled="busy" @click="fix({ action: 'merge', other: c.id })"><Icon name="ph:arrows-merge-bold" />Birleştir</button>
          </li>
        </ul>
      </section>

      <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
      <p class="note">Düzeltmeler kalıcıdır ve <NuxtLink to="/duzeltmeler">Düzeltmeler</NuxtLink> sayfasından geri alınabilir.</p>
    </div>
  </details>
</template>

<style scoped>
.fix { margin-top: 28px; border-top: 1px solid var(--gece-3); }
summary { display: inline-flex; align-items: center; gap: 8px; min-height: 48px; cursor: pointer; color: var(--soluk); list-style: none; }
summary::-webkit-details-marker { display: none; }
summary:hover, .fix[open] summary { color: var(--bilet); }
.body { display: grid; gap: 22px; padding-bottom: 8px; transition: opacity 0.2s; }
.body.busy { opacity: 0.5; }
h3 { margin-bottom: 10px; font-size: 0.9rem; font-weight: 600; color: var(--soluk); }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.subs { margin-top: 8px; }
.chip.small { min-height: 36px; padding: 0 12px; font-size: 0.86rem; }
.list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.list li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid rgb(51 43 92 / 0.6); }
.what { display: grid; min-width: 0; }
.what small { color: var(--soluk); font-size: 0.82rem; }
.note { color: var(--soluk); font-size: 0.86rem; }
.note a { text-decoration: underline; text-underline-offset: 3px; }
.problem { color: var(--tukendi); }
</style>
