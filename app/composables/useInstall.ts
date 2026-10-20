// Adding the site to the home screen. Chrome and Edge offer it through an event the plugin keeps;
// iPhone has no such event, so there it can only be explained.
export interface InstallOffer extends Event { prompt: () => Promise<void>, userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

export function useInstall() {
  const offer = useState<InstallOffer | null>('install-offer', () => null)
  // True when the page runs as the installed app rather than in a browser tab; false on the server.
  const standalone = useState('standalone', () => false)
  const ios = useState('ios', () => false)

  onMounted(() => {
    standalone.value = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
    ios.value = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  })

  async function install() {
    const o = offer.value
    if (!o) return
    await o.prompt()
    await o.userChoice
    offer.value = null
  }
  return { offer, standalone, ios, install }
}
