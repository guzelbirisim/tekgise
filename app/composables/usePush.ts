// Notifications for this browser: whether it can, whether it is on, and turning it on or off.
const toBytes = (base64: string) => Uint8Array.from(atob(base64.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

export function usePush() {
  // 'unsupported' | 'blocked' | 'off' | 'on'; null until checked in the browser.
  const state = useState<'unsupported' | 'blocked' | 'off' | 'on' | null>('push-state', () => null)
  const busy = ref(false)
  const problem = ref('')

  const registration = () => navigator.serviceWorker.register('/sw.js')

  async function check() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) { state.value = 'unsupported'; return }
    if (Notification.permission === 'denied') { state.value = 'blocked'; return }
    const existing = await (await registration()).pushManager.getSubscription()
    state.value = existing && Notification.permission === 'granted' ? 'on' : 'off'
  }
  onMounted(() => { if (state.value === null) check() })

  async function enable() {
    busy.value = true
    problem.value = ''
    try {
      if (await Notification.requestPermission() !== 'granted') { state.value = Notification.permission === 'denied' ? 'blocked' : 'off'; return }
      const reg = await registration()
      await navigator.serviceWorker.ready
      const { key } = await $fetch<{ key: string }>('/api/push')
      const subscription = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) })
      // Subscribing also sends a sample, so it is obvious at once whether it works.
      await $fetch('/api/push', { method: 'POST', body: { subscription: subscription.toJSON(), test: true } })
      state.value = 'on'
    }
    catch (e: any) { problem.value = e?.data?.message ?? 'Bildirimler açılamadı. Tarayıcı ayarlarından bu site için bildirimlere izin verildiğini kontrol et.' }
    finally { busy.value = false }
  }

  async function disable() {
    busy.value = true
    try {
      const subscription = await (await registration()).pushManager.getSubscription()
      if (subscription) {
        await $fetch('/api/push', { method: 'POST', body: { endpoint: subscription.endpoint, off: true } })
        await subscription.unsubscribe()
      }
      state.value = 'off'
    }
    finally { busy.value = false }
  }

  const test = () => $fetch<{ delivered: number }>('/api/push', { method: 'POST', body: { test: true } })
  return { state, busy, problem, enable, disable, test }
}
