<script setup lang="ts">
const me = useMe()
const favorites = useFavorites()
const alerts = useAlerts()

const code = ref('')
const key = ref('')
const message = ref('')
const problem = ref('')
const pretty = (c?: string) => (c ? `${c.slice(0, 4)}-${c.slice(4)}` : '')

async function link() {
  problem.value = message.value = ''
  try {
    await $fetch('/api/me/link', { method: 'POST', body: { code: code.value } })
    // This browser now shares the other device's saved events and alarms.
    await me.refresh()
    favorites.ids.value = await $fetch<string[]>('/api/favorites')
    await alerts.refresh()
    code.value = ''
    message.value = 'Bağlandı. Kaydettiklerin ve alarmların artık iki cihazda da aynı.'
  }
  catch (e: any) { problem.value = e?.data?.message ?? 'Bağlanamadı. Kodu kontrol edip yeniden dene.' }
}

async function unlock() {
  problem.value = message.value = ''
  try {
    await $fetch('/api/me/admin', { method: 'POST', body: { key: key.value.trim() } })
    await me.refresh()
    key.value = ''
    message.value = 'Bu cihaz artık düzeltme yapabilir.'
  }
  catch (e: any) { problem.value = e?.data?.message ?? 'Anahtar kabul edilmedi.' }
}

useSeo(() => ({ title: 'Cihazlar – tekgişe' }))
</script>

<template>
  <main class="wrap page">
    <h1>Cihazlar</h1>
    <p class="lead">Hesap yok. Kaydettiklerin ve alarmların bu tarayıcıya bağlı; başka bir cihazı aynı listeye bağlamak için kod yeter.</p>

    <section>
      <h2>Bu cihazın kodu</h2>
      <p class="code tabular">{{ pretty(me.me.value?.code) || '…' }}</p>
      <p class="note">Diğer cihazda bu sayfayı açıp bu kodu yaz. Kodu bilen herkes listeni görebilir, o yüzden yalnızca kendi cihazlarında kullan.</p>
    </section>

    <section>
      <h2>Başka bir cihazın kodunu gir</h2>
      <form class="row" @submit.prevent="link">
        <input v-model="code" placeholder="ABCD-EFGH" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Cihaz kodu">
        <button class="chip is-on" :disabled="code.replace(/[^a-z0-9]/gi, '').length < 8">Bağla</button>
      </form>
      <p class="note">Bu cihazda kaydettiklerin kaybolmaz; diğer cihazın listesiyle birleşir.</p>
    </section>

    <section>
      <h2>Düzeltme yetkisi</h2>
      <p v-if="me.admin.value" class="note ok"><Icon name="ph:check-circle-fill" />Bu cihaz kategori değiştirebilir, etkinlik birleştirip ayırabilir. <NuxtLink to="/duzeltmeler">Düzeltmeler</NuxtLink></p>
      <template v-else>
        <p class="note">Yanlış birleşmiş etkinlikleri düzeltmek için yönetici anahtarı gerekir. Sitenin çalıştığı bilgisayarda <code>pnpm ingest key</code> komutu anahtarı gösterir.</p>
        <form class="row" @submit.prevent="unlock">
          <input v-model="key" type="password" placeholder="Yönetici anahtarı" autocomplete="off" aria-label="Yönetici anahtarı">
          <button class="chip is-on" :disabled="key.trim().length < 8">Aç</button>
        </form>
      </template>
    </section>

    <p v-if="message" class="done" role="status">{{ message }}</p>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
  </main>
</template>

<style scoped>
.page { padding-top: clamp(28px, 6vw, 64px); min-height: 60vh; max-width: 760px; margin-left: max(var(--gutter), calc((100vw - 1320px) / 2)); }
h1 { font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: clamp(2.4rem, 7vw, 5rem); line-height: 1; letter-spacing: -0.025em; }
.lead { margin-top: 14px; max-width: 58ch; color: var(--soluk); }
section { margin-top: 34px; padding-top: 22px; border-top: 1px solid var(--gece-3); }
h2 { font-family: var(--display); font-stretch: 82%; font-weight: 800; font-size: 1.4rem; letter-spacing: -0.02em; margin-bottom: 10px; }
.code { font-family: var(--display); font-stretch: 90%; font-weight: 800; font-size: clamp(2rem, 7vw, 3.2rem); letter-spacing: 0.06em; color: var(--isik); }
.note { margin-top: 8px; max-width: 60ch; color: var(--soluk); font-size: 0.92rem; }
.note.ok a { text-decoration: underline; text-underline-offset: 3px; }
.note.ok { display: flex; align-items: center; gap: 8px; color: #8be0a4; }
.note code { padding: 2px 6px; border-radius: 6px; background: var(--gece-2); color: var(--bilet); }
.row { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
.row input { flex: 1; min-width: 200px; min-height: 46px; padding: 0 14px; border-radius: 12px; border: 1px solid var(--gece-3); background: var(--gece-2); }
.row input:focus { outline: none; border-color: var(--isik); }
.done { margin-top: 24px; color: #8be0a4; }
.problem { margin-top: 24px; color: var(--tukendi); }
</style>
