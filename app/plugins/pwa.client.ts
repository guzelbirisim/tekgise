// The service worker is registered on every page, not only when notifications are turned on, so pages already
// seen open without a connection. The browser's install offer is held until the person asks for it.
import type { InstallOffer } from '~/composables/useInstall'

export default defineNuxtPlugin(() => {
  if ('serviceWorker' in navigator) {
    const register = () => { navigator.serviceWorker.register('/sw.js').catch(() => {}) }
    if (document.readyState === 'complete') register()
    else window.addEventListener('load', register, { once: true })
  }

  const offer = useState<InstallOffer | null>('install-offer', () => null)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    offer.value = e as InstallOffer
  })
  window.addEventListener('appinstalled', () => { offer.value = null })
})
