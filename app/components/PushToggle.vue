<script setup lang="ts">
const push = usePush()
const sent = ref('')
async function sample() {
  const { delivered } = await push.test()
  sent.value = delivered ? 'Gönderildi.' : 'Gönderilemedi; bildirimi kapatıp yeniden aç.'
  setTimeout(() => { sent.value = '' }, 4000)
}
</script>

<template>
  <section class="push" aria-label="Bildirimler">
    <Icon :name="push.state.value === 'on' ? 'ph:bell-ringing-fill' : 'ph:bell-slash-bold'" class="ico" :class="{ on: push.state.value === 'on' }" />
    <div class="text">
      <template v-if="push.state.value === 'on'">
        <strong>Bu cihazda bildirimler açık</strong>
        <p>Alarmlarına yeni etkinlik eklenince ve kaydettiklerinin fiyatı düşünce ya da bileti tükenince haber veririz.</p>
      </template>
      <template v-else-if="push.state.value === 'blocked'">
        <strong>Bildirimler bu tarayıcıda engelli</strong>
        <p>Adres çubuğundaki kilit simgesinden bu site için bildirimlere izin ver, sonra sayfayı yenile.</p>
      </template>
      <template v-else-if="push.state.value === 'unsupported'">
        <strong>Bu tarayıcı bildirim göndermeye izin vermiyor</strong>
        <p>iPhone'da önce Paylaş menüsünden "Ana Ekrana Ekle" ile siteyi uygulama olarak ekle, sonra oradan aç.</p>
      </template>
      <template v-else>
        <strong>Siteyi açmadan haberdar ol</strong>
        <p>Bildirimleri açarsan yeni etkinlikleri ve fiyat değişikliklerini bu cihaza göndeririz.</p>
      </template>
      <p v-if="push.problem.value" class="problem" role="alert">{{ push.problem.value }}</p>
    </div>
    <div class="actions">
      <button v-if="push.state.value === 'off'" class="chip is-on" :disabled="push.busy.value" @click="push.enable()">Bildirimleri aç</button>
      <template v-else-if="push.state.value === 'on'">
        <button class="chip small" @click="sample">{{ sent || 'Deneme gönder' }}</button>
        <button class="chip small quiet" :disabled="push.busy.value" @click="push.disable()">Kapat</button>
      </template>
    </div>
  </section>
</template>

<style scoped>
.push { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; padding: 16px 18px; margin-bottom: clamp(22px, 4vw, 36px); border-radius: var(--radius); background: rgb(33 27 63 / 0.7); border: 1px solid var(--gece-3); }
.ico { flex: none; font-size: 1.7rem; color: var(--soluk); }
.ico.on { color: var(--isik); }
.text { flex: 1; min-width: 220px; }
.text p { margin-top: 2px; font-size: 0.9rem; color: var(--soluk); max-width: 62ch; }
.problem { color: var(--tukendi) !important; }
.actions { display: flex; gap: 8px; }
.chip.small { min-height: 38px; padding: 0 14px; font-size: 0.88rem; }
.quiet { color: var(--soluk); }
</style>
