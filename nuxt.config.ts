export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  modules: ['@nuxt/icon'],
  css: ['~/assets/main.css'],
  devtools: { enabled: false },
  icon: { serverBundle: 'local', clientBundle: { scan: true } },
  runtimeConfig: { public: { siteUrl: 'https://tekgise.guzelbirisim.com' } },
  app: {
    head: {
      htmlAttrs: { lang: 'tr' },
      title: 'tekgise',
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'theme-color', content: '#17132b' },
        // Installed on an iPhone: opens full screen, with the status bar drawn over the header's own night colour.
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'tekgişe' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
        { name: 'format-detection', content: 'telephone=no' },
        { name: 'referrer', content: 'no-referrer' },
      ],
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800&family=Instrument+Sans:wght@400..700&display=swap' },
      ],
    },
  },
  // The daily refresh runs inside the server at 05:00 (server time), so it only happens while the site is up.
  // Sellers that limit requests are read all day, as fast as they allow (core/trickle.ts); the task looks every minute whether there is work.
  nitro: { experimental: { tasks: true }, scheduledTasks: { '0 5 * * *': ['refresh'], '* * * * *': ['trickle', 'geocode'] } },
  typescript: { tsConfig: { compilerOptions: { allowImportingTsExtensions: true } } },
})
