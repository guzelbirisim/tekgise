/** Tells the server, once the page is really on screen, that an event, artist or venue was opened. Nothing about the visitor is sent along. */
export function tellInterest(kind: 'event' | 'artist' | 'venue', id: string, what: 'open' | 'ticket' = 'open') {
  // keepalive: the visitor may leave for the seller at the same moment.
  fetch('/api/interest', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, id, what }) }).catch(() => {})
}
export function useInterest(kind: 'event' | 'artist' | 'venue', id: () => string | undefined) {
  onMounted(() => { watch(id, (now) => { if (now) tellInterest(kind, now) }, { immediate: true }) })
}
