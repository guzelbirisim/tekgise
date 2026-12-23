<script setup lang="ts">
const alerts = useAlerts()
onMounted(() => alerts.refresh())

const since = (iso: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }).format(new Date(iso))

useSeo(() => ({ title: 'Alarmlar – tekgişe' }))
</script>

<template>
  <main class="wrap page">
    <h1>Alarmlar</h1>
    <p class="lead">Bir aramaya, sanatçıya ya da mekana alarm kurduğunda, sonradan eklenen etkinlikler burada birikir.</p>

    <PushToggle />
    <SkeletonGrid v-if="!alerts.loaded.value" :count="5" heading />

    <article v-for="a in alerts.alerts.value" :key="a.id" class="alert" :class="{ fresh: a.fresh }">
      <header>
        <div>
          <h2><NuxtLink :to="a.link">{{ a.label }}</NuxtLink></h2>
          <p class="sub">
            <strong v-if="a.fresh" class="new tabular">{{ a.fresh }} yeni</strong>
            <span v-else>{{ since(a.seenAt) }} tarihinden beri yeni etkinlik yok</span>
            <span class="tabular">Toplam {{ a.total }} etkinlik</span>
          </p>
        </div>
        <div class="actions">
          <button v-if="a.fresh" class="chip small" @click="alerts.markSeen(a.id)"><Icon name="ph:check-bold" />Gördüm</button>
          <NuxtLink :to="a.link" class="chip small">Tümünü aç</NuxtLink>
          <button class="chip small quiet" :aria-label="`${a.label} alarmını sil`" @click="alerts.remove(a.id)"><Icon name="ph:trash-bold" /></button>
        </div>
      </header>
      <div v-if="a.items.length" class="grid"><EventCard v-for="e in a.items" :key="e.id" :event="e" show-day /></div>
    </article>

    <div v-if="alerts.loaded.value && !alerts.alerts.value.length" class="nothing">
      <p>Henüz alarmın yok. Ana sayfada bir şehir ve kategori seçip "Alarm kur" de, ya da bir sanatçı sayfasından kur.</p>
      <NuxtLink to="/" class="chip is-on">Arama yap</NuxtLink>
    </div>
  </main>
</template>

<style scoped>
.page { padding-top: clamp(28px, 6vw, 64px); min-height: 60vh; }
h1 { font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: clamp(2.4rem, 7vw, 5rem); line-height: 1; letter-spacing: -0.025em; }
.lead { margin: 14px 0 clamp(22px, 4vw, 40px); max-width: 56ch; color: var(--soluk); }

.alert { padding: 18px 0 26px; border-top: 1px solid var(--gece-3); }
.alert header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 20px; }
.alert h2 { font-family: var(--display); font-stretch: 84%; font-weight: 750; font-size: clamp(1.25rem, 2.6vw, 1.7rem); letter-spacing: -0.01em; line-height: 1.1; }
.alert h2 a:hover { text-decoration: underline; text-decoration-color: var(--isik); text-underline-offset: 4px; }
.sub { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 6px; font-size: 0.9rem; color: var(--soluk); }
.new { padding: 1px 9px; border-radius: 999px; background: var(--isik); color: var(--murekkep); }
.actions { display: flex; gap: 8px; }
.chip.small { min-height: 36px; padding: 0 12px; font-size: 0.88rem; }
.quiet { color: var(--soluk); }
.alert .grid { margin-top: 20px; }
.nothing { display: grid; justify-items: start; gap: 16px; max-width: 48ch; color: var(--soluk); }
</style>
