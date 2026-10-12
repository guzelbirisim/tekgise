// True on phone-width screens. Always false while rendering on the server, then corrected in the browser.
export function useIsMobile() {
  const mobile = useState('is-mobile', () => false)
  onMounted(() => {
    const query = window.matchMedia('(max-width: 720px)')
    mobile.value = query.matches
    const update = (e: MediaQueryListEvent) => { mobile.value = e.matches }
    query.addEventListener('change', update)
    onBeforeUnmount(() => query.removeEventListener('change', update))
  })
  return mobile
}
