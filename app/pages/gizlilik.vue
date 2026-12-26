<script setup lang="ts">
const site = useRuntimeConfig().public.siteUrl
useSeo(() => ({ title: 'Gizlilik – tekgişe', description: 'tekgişe hangi bilgileri tutar, ne kadar süre tutar ve nasıl sildirirsin.', path: '/gizlilik', schema: [breadcrumbs(site, [['Gizlilik', '/gizlilik']])] }))
</script>

<template>
  <main class="wrap page">
    <h1>Gizlilik</h1>
    <p class="lead">tekgişe'de hesap yok: adını, e-postanı ya da telefonunu sormayız. Reklam ve reklam amaçlı takip de yok. Sitenin çalışması için tutulanlar aşağıda.</p>

    <section>
      <h2>Siteden kim sorumlu?</h2>
      <p>tekgişe'yi Bedir Han Dinç işletir; KVKK'ya göre veri sorumlusu odur. Ulaşmak için: <a href="mailto:iletisim@tekgise.com">iletisim@tekgise.com</a></p>
    </section>
    <section>
      <h2>Kaydettiklerin ve alarmların</h2>
      <p>Tarayıcına rastgele bir numara içeren bir çerez koyarız (<code>cihaz</code>, 2 yıl). Kaydettiğin etkinlikler, kurduğun alarmlar, cihaz bağlama kodun ve takvim adresin bu numaraya bağlı olarak sunucumuzda durur. Kim olduğunu bu numaradan bilemeyiz.</p>
      <p>Hiçbir şey kaydetmeyen, alarm kurmayan ve bildirim açmayan tarayıcıların kaydı yaklaşık bir ay sonra silinir. Diğerleri sen kaldırana kadar kalır.</p>
    </section>
    <section>
      <h2>Bildirimler</h2>
      <p>Bildirimleri açarsan tarayıcının verdiği bildirim adresini saklarız. Bildirimler tarayıcını yapan şirketin (Google, Apple, Mozilla ya da Microsoft) sunucularından geçerek sana ulaşır. Kapattığında adres silinir.</p>
    </section>
    <section>
      <h2>Ziyaret sayıları</h2>
      <p>Popüler etkinlikleri öne çıkarmak için sayfa açılışlarını, "Bilet al" tıklamalarını, kaydetmeleri ve alarmları sayarız. Yalnızca günlük toplamlar yazılır ve 90 gün sonra silinir.</p>
      <p>Aynı kişiyi iki kez saymamak ve kötüye kullanımı önlemek için IP adresin kısa süre bellekte işlenir. Sayımda geri çevrilemeyen bir işarete dönüştürülür ve ertesi gün geçersiz olur; veritabanına yazılmaz.</p>
    </section>
    <section>
      <h2>Hata bildirimleri</h2>
      <p>Bir hata bildirdiğinde yazdığın not, etkinlik ve çerezindeki numara saklanır; inceleme bitince silinir. Nota kişisel bilgi yazma.</p>
    </section>
    <section>
      <h2>Yalnızca tarayıcında duranlar</h2>
      <p>Seçtiğin şehirler bir çerezde (<code>sehirler</code>, 1 yıl); son baktıkların, kayıtlı filtrelerin ve bildirim teklifini kapattığın bilgisi tarayıcının kendi deposunda tutulur. Tarayıcının site verilerini silersen bunlar da gider.</p>
    </section>
    <section>
      <h2>Neye dayanarak tutuyoruz?</h2>
      <ul>
        <li>Kaydettiklerin, alarmların, cihaz bağlama ve bildirimler: istediğin hizmeti verebilmek için (KVKK madde 5/2-c).</li>
        <li>Ziyaret sayıları, kötüye kullanımı önleme ve hata bildirimleri: siteyi güvenli ve doğru tutmaktaki meşru menfaatimiz için (KVKK madde 5/2-f).</li>
      </ul>
      <p>Bu bilgiler bu sayfada yazan şekilde, siteyi kullanırken otomatik olarak ya da senin girmenle toplanır. Kimseye satılmaz.</p>
    </section>
    <section>
      <h2>Veriler nerede durur?</h2>
      <p>Sunucumuz Almanya'da, Hetzner'in veri merkezindedir; yani yukarıdaki bilgiler Türkiye dışında saklanır. Cloudflare ve bildirim hizmetleri de verileri başka ülkelerde işleyebilir.</p>
    </section>
    <section>
      <h2>Bağlandığın başka hizmetler</h2>
      <ul>
        <li>Site Cloudflare üzerinden yayınlanır. Cloudflare, bağlantını iletmek ve siteyi korumak için IP adresini görür.</li>
        <li>Bazı afişler doğrudan bilet satıcılarının sunucularından yüklenir; o satıcı IP adresini görebilir.</li>
        <li>Haritayı açarsan harita görüntüleri OpenStreetMap'ten gelir.</li>
        <li>"Bilet al" seni satıcının sitesine götürür. Orada satıcının kendi kuralları geçerlidir; ödeme ve bilet bilgilerin bize ulaşmaz.</li>
      </ul>
    </section>
    <section>
      <h2>Silme ve sorular</h2>
      <p><NuxtLink to="/kaydedilenler">Kaydettiklerini</NuxtLink> ve <NuxtLink to="/alarmlar">alarmlarını</NuxtLink> kendin silebilirsin. Çerezi silmek sunucudaki listeyi silmez; tamamını sildirmek için önce <NuxtLink to="/cihazlar">Cihazlar</NuxtLink> sayfasındaki kodunu bize gönder.</p>
      <p>KVKK'nın 11. maddesine göre hakkında ne tutulduğunu sorabilir, düzeltilmesini ya da silinmesini isteyebilirsin: <a href="mailto:iletisim@tekgise.com">iletisim@tekgise.com</a></p>
    </section>
    <p class="date">Son değişiklik: 26 Aralık 2026</p>
  </main>
</template>

<style scoped>
.page { padding-top: clamp(28px, 6vw, 72px); min-height: 70vh; }
h1 { font-family: var(--display); font-stretch: 76%; font-weight: 800; font-size: clamp(2.5rem, 8vw, 6rem); line-height: 0.98; letter-spacing: -0.025em; }
.lead { margin-top: 18px; max-width: 58ch; font-size: 1.12rem; }
section { max-width: 68ch; margin-top: clamp(28px, 4vw, 42px); }
h2 { margin-bottom: 8px; font-family: var(--display); font-stretch: 82%; font-weight: 800; font-size: 1.5rem; }
p + p { margin-top: 10px; }
section p, li { color: var(--soluk); line-height: 1.6; }
ul + p { margin-top: 10px; }
ul { margin: 0; padding-left: 1.2em; }
li + li { margin-top: 6px; }
section a { color: var(--isik); text-decoration: underline; text-underline-offset: 3px; }
code { color: var(--bilet); }
.date { margin-top: 36px; color: var(--soluk); font-size: 0.88rem; }
</style>
