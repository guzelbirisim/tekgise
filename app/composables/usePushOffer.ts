// After something is saved, offers to send its price drops as notifications. "Not now" is respected for a month.
const KEY = 'tekgise:bildirim-teklifi'
const QUIET = 30 * 86400e3

export function usePushOffer() {
  const open = useState('push-offer', () => false)
  function offer() {
    let declined = 0
    try { declined = Number(localStorage.getItem(KEY)) || 0 }
    catch { /* storage is off: ask */ }
    if (Date.now() - declined > QUIET) open.value = true
  }
  function decline() {
    open.value = false
    try { localStorage.setItem(KEY, String(Date.now())) }
    catch { /* asked again next time */ }
  }
  return { open, offer, decline }
}
