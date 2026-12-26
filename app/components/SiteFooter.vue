<script setup lang="ts">
defineProps<{ updated?: string | null }>()
const install = useInstall()
const groups = [
  { title: 'Etkinlikler', links: [['Bugün', landingPath(null, null, 'bugun')], ['Bu hafta sonu', landingPath(null, null, 'hafta-sonu')], ['Konser', landingPath(null, 'konser')], ['Tiyatro', landingPath(null, 'tiyatro')], ['Stand-up', landingPath(null, 'standup')], ['Çocuk', landingPath(null, 'cocuk')]] },
  { title: 'Şehirler', links: ['İstanbul', 'Ankara', 'İzmir', 'Antalya', 'Bursa', 'Eskişehir'].map(c => [c, landingPath(c, null)]) },
  { title: 'Rehber', links: [['Mekanlar', '/mekanlar'], ['Sanatçılar', '/sanatcilar'], ['Site durumu', '/durum'], ['Gizlilik', '/gizlilik']] },
  { title: 'Senin için', links: [['Kaydedilenler', '/kaydedilenler'], ['Alarmlar', '/alarmlar'], ['Cihazlarını bağla', '/cihazlar']] },
] as { title: string, links: [string, string][] }[]
</script>

<template>
  <footer class="foot">
    <div class="wrap inner">
      <div class="about">
        <NuxtLink to="/" class="mark" aria-label="tekgişe ana sayfa"><Logo /></NuxtLink>
        <p>tekgişe bilet satmaz. Satıcıların fiyatlarını yan yana gösterir ve seni bileti satan sayfaya götürür; son fiyat ve yer durumu orada belli olur.</p>
        <button v-if="install.offer.value" type="button" class="chip small" @click="install.install()">Uygulama olarak yükle</button>
        <p v-else-if="install.ios.value && !install.standalone.value">iPhone'da Paylaş menüsünden "Ana Ekrana Ekle" ile uygulama olarak kullanabilirsin.</p>
      </div>
      <nav class="groups" aria-label="Site haritası">
        <section v-for="g in groups" :key="g.title">
          <h2>{{ g.title }}</h2>
          <ul><li v-for="[label, to] in g.links" :key="to"><NuxtLink :to="to" :prefetch="false">{{ label }}</NuxtLink></li></ul>
        </section>
      </nav>
      <div class="last">
        <p v-if="updated">Son güncelleme {{ updated }}. Liste her sabah 05:00'te yenilenir.</p>
        <a class="mail" href="mailto:iletisim@tekgise.com">iletisim@tekgise.com</a>
      </div>
    </div>
  </footer>
</template>

<style scoped>
/* The top edge is a ticket's perforation: a row of holes the page shows through. */
.foot {
  margin-top: clamp(56px, 9vw, 110px);
  padding-block: clamp(44px, 6vw, 68px) calc(32px + env(safe-area-inset-bottom));
  background: var(--gece-2);
  -webkit-mask: radial-gradient(circle at 50% 0, transparent 5px, #000 5.6px) 50% 0 / 20px 100% repeat-x;
  mask: radial-gradient(circle at 50% 0, transparent 5px, #000 5.6px) 50% 0 / 20px 100% repeat-x;
  font-size: 0.94rem;
}
.inner { display: grid; grid-template-columns: minmax(240px, 1fr) 2.2fr; gap: 40px clamp(32px, 7vw, 110px); }
.about { display: grid; justify-items: start; align-content: start; gap: 16px; color: var(--soluk); }
.about p { max-width: 40ch; }
.mail { margin-left: auto; color: var(--bilet); text-decoration: underline; text-underline-offset: 3px; }
.mail:hover { color: var(--isik); }
.mark { display: block; }
.groups { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 28px 20px; }
h2 { margin-bottom: 8px; font-family: var(--display); font-stretch: 82%; font-weight: 800; font-size: 1.1rem; }
ul { margin: 0; padding: 0; list-style: none; }
li a { display: inline-flex; align-items: center; min-height: 34px; color: var(--soluk); }
li a:hover { color: var(--bilet); text-decoration: underline; text-underline-offset: 3px; }
.last { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 24px; padding-top: 20px; border-top: 1px solid var(--gece-3); color: var(--soluk); font-size: 0.86rem; }
@media (max-width: 900px) { .inner { grid-template-columns: 1fr; } }
@media (max-width: 560px) { .groups { grid-template-columns: 1fr 1fr; } li a { min-height: 42px; } }
</style>
